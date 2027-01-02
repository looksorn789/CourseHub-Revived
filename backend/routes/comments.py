from bson import ObjectId
from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import jwt_required, get_jwt_identity
from models.comment import Comment
from routes.post import visible_post
from utils.blocks import blocked_ids
from utils.cleanup import delete_comments
from utils.helpers import serialize_mongo_doc, get_user_id
from utils.text import plain_text

comment_bp = Blueprint('comment_bp', __name__)

MAX_COMMENT_LENGTH = 5000


def _content_error(data):
    """A 400 response if the comment's text is missing or too long, else None."""
    content = data.get("content")
    if isinstance(content, str) and 0 < len(plain_text(content)) <= MAX_COMMENT_LENGTH:
        return None
    return jsonify({
        "success": False,
        "error": f"Comments must be 1 to {MAX_COMMENT_LENGTH} characters",
    }), 400


def _can_answer(comment, user_id):
    """Whether the user may reply to or like this comment."""
    return bool(
        comment
        and visible_post(comment["post_id"], user_id)
        and ObjectId(comment["user_id"]) not in blocked_ids(current_app.db, user_id)
    )


def _mark_liked_comments(comment_model, comments, user_id):
    """Set "liked" on each comment and reply for the signed-in user."""
    if not comments:
        return  # nothing to mark; skip the likes lookup

    # Get all comment IDs (including replies)
    comment_ids = []
    for comment in comments:
        comment_ids.append(comment["_id"])
        comment_ids.extend(reply["_id"] for reply in comment.get("replies", []))

    liked_comments = comment_model.get_user_comment_likes(user_id, comment_ids)

    for comment in comments:
        comment["liked"] = comment["_id"] in liked_comments
        for reply in comment.get("replies", []):
            reply["liked"] = reply["_id"] in liked_comments


@comment_bp.route('/post/<post_id>/comments', methods=['GET'])
@jwt_required()
def get_comments(post_id):
    """Get comments with threads for a post the signed-in user may see"""
    try:
        user_id = get_user_id(get_jwt_identity())
        if not user_id:
            return jsonify({"success": False, "error": "User not found"}), 404
        if not visible_post(post_id, user_id):
            return jsonify({"success": False, "error": "Post not found"}), 404

        page = int(request.args.get("page", 1))
        per_page = min(int(request.args.get("per_page", 20)), 50)
        sort_by = request.args.get("sort", "recent")

        current_app.logger.debug(f"Fetching comments for post: {post_id}")
        current_app.logger.debug(f"Page: {page}, Per page: {per_page}, Sort: {sort_by}")

        comment_model = Comment(current_app.db, current_app.supabase)
        comments, total = comment_model.get_comments_with_threads(
            post_id,
            page=page,
            per_page=per_page,
            sort_by=sort_by,
            hidden_users=blocked_ids(current_app.db, user_id),
        )

        current_app.logger.debug(f"Found {len(comments)} comments")

        try:
            _mark_liked_comments(comment_model, comments, user_id)
        except Exception as e:
            current_app.logger.warning(f"Error processing likes: {str(e)}")

        # Serialize the response
        serialized_comments = serialize_mongo_doc(comments)

        response_data = {
            "success": True,
            "data": {
                "comments": serialized_comments,
                "total": total,
                "page": page,
                "per_page": per_page,
                "total_pages": (total + per_page - 1) // per_page
            }
        }

        current_app.logger.debug("Successfully fetched comments")
        return jsonify(response_data)

    except Exception as e:
        current_app.logger.error(f"Error getting comments: {str(e)}")
        return jsonify({
            "success": False,
            "error": "Error retrieving comments",
            "details": str(e)
        }), 500

@comment_bp.route('/post/<post_id>/comments', methods=['POST'])
@jwt_required()
def create_comment(post_id):
    """Create a new comment"""
    try:
        user_id = get_user_id(get_jwt_identity())
        if not user_id:
            return jsonify({
                "success": False,
                "error": "User not found"
            }), 404

        data = request.get_json()
        if not data:
            return jsonify({
                "success": False,
                "error": "No data provided"
            }), 400
        content_error = _content_error(data)
        if content_error:
            return content_error

        if not visible_post(post_id, user_id):
            return jsonify({"success": False, "error": "Post not found"}), 404

        # Prepare comment data
        comment_data = {
            "post_id": post_id,
            "user_id": user_id,
            "content": data.get("content")
        }

        current_app.logger.debug(f"Creating comment for post: {post_id}")
        comment_model = Comment(current_app.db, current_app.supabase)
        comment, error = comment_model.create_comment(comment_data)

        if error:
            return jsonify({
                "success": False,
                "error": "Failed to create comment",
                "details": error
            }), 400

        if comment:
            # Serialize the response
            serialized_comment = serialize_mongo_doc(comment)

            current_app.logger.debug(f"Created comment: {serialized_comment}")

            return jsonify({
                "success": True,
                "message": "Comment created successfully",
                "data": serialized_comment
            }), 201

        return jsonify({
            "success": False,
            "error": "Failed to create comment"
        }), 500

    except Exception as e:
        current_app.logger.error(f"Error creating comment: {str(e)}")
        return jsonify({
            "success": False,
            "error": "Error creating comment",
            "details": str(e)
        }), 500

@comment_bp.route('/<comment_id>/replies', methods=['POST'])
@jwt_required()
def create_reply(comment_id):
    """Create a reply to a comment"""
    try:
        user_id = get_user_id(get_jwt_identity())
        if not user_id:
            return jsonify({
                "success": False,
                "error": "User not found"
            }), 404

        data = request.get_json()
        if not data:
            return jsonify({
                "success": False,
                "error": "No data provided"
            }), 400
        content_error = _content_error(data)
        if content_error:
            return content_error

        # Get parent comment for post_id
        comment_model = Comment(current_app.db, current_app.supabase)
        parent_comment = comment_model.find_by_id(comment_id)

        if not _can_answer(parent_comment, user_id):
            return jsonify({
                "success": False,
                "error": "Parent comment not found"
            }), 404

        # Prepare reply data
        reply_data = {
            "post_id": parent_comment["post_id"],
            "user_id": user_id,
            "content": data.get("content"),
            "parent_id": comment_id
        }

        current_app.logger.debug(f"Creating reply to comment: {comment_id}")
        created_reply, error = comment_model.create_comment(reply_data)

        if error:
            return jsonify({
                "success": False,
                "error": "Failed to create reply",
                "details": error
            }), 400

        # Serialize the response
        serialized_reply = serialize_mongo_doc(created_reply)

        return jsonify({
            "success": True,
            "message": "Reply created successfully",
            "data": serialized_reply
        }), 201

    except Exception as e:
        current_app.logger.error(f"Error creating reply: {str(e)}")
        return jsonify({
            "success": False,
            "error": "Error creating reply",
            "details": str(e)
        }), 500

@comment_bp.route('/<comment_id>', methods=['PATCH'])
@jwt_required()
def update_comment(comment_id):
    """Update a comment or reply"""
    try:
        user_id = get_user_id(get_jwt_identity())
        if not user_id:
            return jsonify({
                "success": False,
                "error": "User not found"
            }), 404

        data = request.get_json()
        if not data or "content" not in data:
            return jsonify({
                "success": False,
                "error": "Content is required"
            }), 400
        content_error = _content_error(data)
        if content_error:
            return content_error

        current_app.logger.debug(f"Updating comment/reply: {comment_id}")
        comment_model = Comment(current_app.db, current_app.supabase)
        comment = comment_model.find_by_id(comment_id)
        if not comment or not visible_post(comment["post_id"], user_id):
            return jsonify({"success": False, "error": "Comment not found"}), 404
        updated_comment, error = comment_model.update_comment(
            comment_id,
            user_id,
            data["content"]
        )

        if error:
            return jsonify({
                "success": False,
                "error": error
            }), 400

        return jsonify({
            "success": True,
            "message": "Comment updated successfully",
            "data": updated_comment
        })

    except Exception as e:
        current_app.logger.error(f"Error updating comment: {str(e)}")
        return jsonify({
            "success": False,
            "error": "Error updating comment",
            "details": str(e)
        }), 500

@comment_bp.route('/<comment_id>', methods=['DELETE'])
@jwt_required()
def delete_comment(comment_id):
    """Delete a comment or reply"""
    try:
        user_id = get_user_id(get_jwt_identity())
        if not user_id:
            return jsonify({
                "success": False,
                "error": "User not found"
            }), 404

        current_app.logger.debug(f"Deleting comment/reply: {comment_id}")
        comment = Comment(current_app.db, current_app.supabase).find_by_id(comment_id)
        if not comment or comment["user_id"] != user_id:
            return jsonify({
                "success": False,
                "error": "Comment not found or unauthorized"
            }), 400
        # With its replies and all their likes.
        delete_comments(current_app.db, {"_id": ObjectId(comment_id)})

        return jsonify({
            "success": True,
            "message": "Comment deleted successfully"
        })

    except Exception as e:
        current_app.logger.error(f"Error deleting comment: {str(e)}")
        return jsonify({
            "success": False,
            "error": "Error deleting comment",
            "details": str(e)
        }), 500

@comment_bp.route('/<comment_id>/like', methods=['POST'])
@jwt_required()
def toggle_like(comment_id):
    """Toggle like for a comment or reply"""
    try:
        user_id = get_user_id(get_jwt_identity())
        if not user_id:
            return jsonify({
                "success": False,
                "error": "User not found"
            }), 404

        current_app.logger.debug(f"Toggling like for comment/reply: {comment_id}")
        comment_model = Comment(current_app.db, current_app.supabase)
        comment = comment_model.find_by_id(comment_id)
        if not _can_answer(comment, user_id):
            return jsonify({"success": False, "error": "Comment not found"}), 404
        success, message = comment_model.toggle_like(comment_id, user_id)

        if not success:
            return jsonify({
                "success": False,
                "error": message
            }), 400

        comment = comment_model.find_by_id(comment_id) or {}
        return jsonify({
            "success": True,
            "message": message,
            "data": {
                "liked": comment_id in comment_model.get_user_comment_likes(user_id, [comment_id]),
                "likes": comment.get("likes", 0),
            },
        })

    except Exception as e:
        current_app.logger.error(f"Error toggling like: {str(e)}")
        return jsonify({
            "success": False,
            "error": "Error toggling like",
            "details": str(e)
        }), 500

# Error handlers
@comment_bp.errorhandler(400)
def handle_bad_request(e):
    return jsonify({
        "error": "Bad Request",
        "message": str(e)
    }), 400

@comment_bp.errorhandler(401)
def handle_unauthorized(_e):
    return jsonify({
        "error": "Unauthorized",
        "message": "Authentication required"
    }), 401

@comment_bp.errorhandler(403)
def handle_forbidden(_e):
    return jsonify({
        "error": "Forbidden",
        "message": "Insufficient permissions"
    }), 403

@comment_bp.errorhandler(404)
def handle_not_found(e):
    return jsonify({
        "error": "Not Found",
        "message": str(e)
    }), 404

@comment_bp.errorhandler(500)
def handle_server_error(e):
    current_app.logger.error(f"Server error: {str(e)}")
    return jsonify({
        "error": "Internal Server Error",
        "message": "An unexpected error occurred",
        "details": str(e)
    }), 500
