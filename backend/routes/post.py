from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from flask import Blueprint, request, jsonify, current_app
from bson import ObjectId
from bson.errors import InvalidId
import bleach
from flask_jwt_extended import jwt_required, get_jwt_identity, verify_jwt_in_request
from models.post import Post, PostType
from models.post_reaction import REACTION_TYPES, PostReactions
from models.saved_post import SavedPosts
from models.forum import ForumStatus, ForumVisibility
from models.friend_request import RequestStatus
from routes.forum import visible_forum
from routes.search import hidden_forum_ids
from utils.blocks import hide_blocked
from utils.cleanup import delete_posts, update_shares
from utils.cache import popular_tags as popular_tags_cache
from utils.helpers import serialize_mongo_doc, get_user_id
from utils.storage import POST_IMAGE_BUCKET, read_image_upload, remove_images, upload_image

post_bp = Blueprint("post_bp", __name__)

@post_bp.route("/forum/<forum_id>", methods=["POST"])
@jwt_required()
def create_post(forum_id):
    """Create a new post"""
    try:
        # Get user
        user_id = get_user_id(get_jwt_identity())
        if not user_id:
            return jsonify({"success": False, "error": "User not found"}), 404
        if not visible_forum(forum_id, user_id):
            return jsonify({"success": False, "error": "Forum not found"}), 404

        # Get and validate request data
        data = request.get_json()
        if not data:
            return jsonify({
                "success": False,
                "error": "No data provided",
                "details": "Request body is empty"
            }), 400

        # Clean and prepare post data
        post_data = {
            "forum_id": forum_id,
            "user_id": user_id,
            "title": bleach.clean(str(data.get("title", "")).strip()),
            "content": bleach.clean(
                str(data.get("content", "")).strip(),
                tags=["p", "br", "strong", "em", "u", "code", "pre", "blockquote"],
                strip=True
            ),
            "type": str(data.get("type", "")).strip(),
            "tags": [bleach.clean(tag) for tag in data.get("tags", [])][:5]
        }

        # Create post
        post_model = Post(current_app.db, current_app.supabase)
        post_id, error = post_model.create_post(post_data)

        if error:
            return jsonify({
                "success": False,
                "error": "Failed to create post",
                "details": error
            }), 400

        # Get created post
        created_post = post_model.find_by_id(post_id)
        if not created_post:
            return jsonify({
                "success": False,
                "error": "Error retrieving created post"
            }), 500

        # Format response
        response_data = {
            "id": str(created_post["_id"]),
            "forum_id": str(created_post["forum_id"]),
            "user_id": str(created_post["user_id"]),
            "title": created_post["title"],
            "content": created_post["content"],
            "tags": post_data.get("tags", []),
            "images": created_post.get("images", []),
            "type": created_post["type"],
            "created_at": created_post["created_at"],
            "updated_at": created_post["updated_at"],
            "last_activity_at": created_post["last_activity_at"],
            "view_count": created_post["view_count"],
            "metadata": created_post.get("metadata", {})
        }

        return jsonify({
            "success": True,
            "message": "Post created successfully",
            "data": response_data
        }), 201

    except Exception as e:
        current_app.logger.error(f"Error creating post: {str(e)}")
        return jsonify({
            "success": False,
            "error": "Error creating post",
            "details": str(e)
        }), 500


@post_bp.route("/<post_id>", methods=["GET"])
@jwt_required()
def get_post(post_id):
    """One post with its author and forum (e.g. opened from search)."""
    try:
        user_id = get_user_id(get_jwt_identity())
        if not user_id:
            return jsonify({"success": False, "error": "User not found"}), 404
        hidden = hidden_forum_ids(current_app.db, user_id)
        posts, _ = Post(current_app.db, current_app.supabase).list_posts_with_authors(
            {
                "_id": ObjectId(post_id),
                "forum_id": {"$nin": hidden},
                "user_id": hide_blocked(current_app.db, user_id),
            },
            per_page=1,
            include_forum=True,
            viewer_id=user_id,
        )
        if not posts:
            return jsonify({"success": False, "error": "Post not found"}), 404
        return jsonify({"success": True, "data": serialize_mongo_doc(posts[0])})
    except InvalidId:
        return jsonify({"success": False, "error": "Post not found"}), 404
    except Exception as e:
        current_app.logger.error(f"Error getting post: {str(e)}")
        return jsonify({"success": False, "error": "Error retrieving post"}), 500


def clean_post_edit(data):
    """(fields to save, None) or (None, error)."""
    update_data = {}
    if "title" in data:
        update_data["title"] = bleach.clean(str(data["title"]).strip())
    if "content" in data:
        update_data["content"] = bleach.clean(
            str(data["content"]).strip(),
            tags=["p", "br", "strong", "em", "u", "code", "pre", "blockquote"],
            strip=True
        )
    if "type" in data:
        update_data["type"] = str(data["type"]).strip()
        if update_data["type"] not in [t.value for t in PostType]:
            return None, f"Type must be one of: {', '.join(t.value for t in PostType)}"
    if "tags" in data:
        if not isinstance(data["tags"], list):
            return None, "Tags must be a list"
        update_data["tags"] = [bleach.clean(str(tag)) for tag in data["tags"]][:5]
    return update_data, None


@post_bp.route("/<post_id>", methods=["PUT", "PATCH"])
@jwt_required()
def update_post(post_id):
    """Update post"""
    try:
        # Get user
        supabase_user_id = get_jwt_identity()
        user_id = get_user_id(supabase_user_id)
        if not user_id:
            return jsonify({
                "success": False,
                "error": "User not found"
            }), 404

        # Get post
        post_model = Post(current_app.db, current_app.supabase)
        post = post_model.find_by_id(post_id)

        if not post:
            return jsonify({
                "success": False,
                "error": "Post not found"
            }), 404

        # Check ownership
        if str(post["user_id"]) != user_id:
            return jsonify({
                "success": False,
                "error": "Unauthorized to update this post"
            }), 403
        # E.g. they left a private channel: they can delete it, not add to it.
        if not visible_post(post_id, user_id):
            return jsonify({"success": False, "error": "Post not found"}), 404

        # Get and validate request data
        data = request.get_json()
        if not data:
            return jsonify({
                "success": False,
                "error": "No data provided",
                "details": "Request body is empty"
            }), 400

        update_data, error = clean_post_edit(data)
        if error:
            return jsonify({"success": False, "error": error, "details": error}), 400

        # Update post
        success, error = post_model.update_post(post_id, update_data, user_id)

        if not success:
            return jsonify({
                "success": False,
                "error": "Failed to update post",
                "details": error
            }), 400

        update_shares(current_app.db, post["_id"])
        popular_tags_cache.clear()

        # Get updated post
        updated_post = post_model.find_by_id(post_id)
        if not updated_post:
            return jsonify({
                "success": False,
                "error": "Error retrieving updated post"
            }), 500

        # Serialize the complete post data
        serialized_post = serialize_mongo_doc({
            "_id": updated_post["_id"],
            "forum_id": updated_post["forum_id"],
            "user_id": updated_post["user_id"],
            "title": updated_post["title"],
            "content": updated_post["content"],
            "type": updated_post["type"],
            "tags": updated_post.get("tags", []),
            "images": updated_post.get("images", []),
            "created_at": updated_post["created_at"],
            "updated_at": updated_post["updated_at"],
            "last_activity_at": updated_post["last_activity_at"],
            "view_count": updated_post.get("view_count", 0),
            "metadata": {
                "last_edited_by": updated_post["metadata"].get("last_edited_by"),
                "last_edited_at": updated_post["metadata"].get("last_edited_at"),
                "edit_history": updated_post["metadata"].get("edit_history", []),
                "views": updated_post["metadata"].get("views", 0),
                "trending_score": updated_post["metadata"].get("trending_score", 0)
            }
        })

        return jsonify({
            "success": True,
            "message": "Post updated successfully",
            "data": serialized_post
        })

    except Exception as e:
        current_app.logger.error(f"Error updating post: {str(e)}")
        return jsonify({
            "success": False,
            "error": "Error updating post",
            "details": str(e)
        }), 500


@post_bp.route("/<post_id>", methods=["DELETE"])
@jwt_required()
def delete_post(post_id):
    """Delete post"""
    try:
        # Get user
        supabase_user_id = get_jwt_identity()
        user_id = get_user_id(supabase_user_id)
        if not user_id:
            return jsonify({
                "success": False,
                "error": "User not found"
            }), 404

        # Get post
        post_model = Post(current_app.db, current_app.supabase)
        post = post_model.find_by_id(post_id)

        if not post:
            return jsonify({
                "success": False,
                "error": "Post not found"
            }), 404

        # Check ownership
        if str(post["user_id"]) != user_id:
            return jsonify({
                "success": False,
                "error": "Unauthorized to delete this post"
            }), 403

        # With its photos, comments, reactions, saves and chat shares.
        delete_posts(current_app.db, {"_id": post["_id"]})
        popular_tags_cache.clear()

        return jsonify({
            "success": True,
            "message": "Post deleted successfully",
            "data": {"post_id": post_id}
        })

    except Exception as e:
        current_app.logger.error(f"Error deleting post: {str(e)}")
        return jsonify({
            "success": False,
            "error": "Error deleting post",
            "details": str(e)
        }), 500


MAX_POST_IMAGES = 4
MAX_POST_IMAGE_BYTES = 5 * 1024 * 1024


def _own_post_or_error(post_id):
    """(post, None) if the signed-in user wrote the post, else (None, response)."""
    user_id = get_user_id(get_jwt_identity())
    if not user_id:
        return None, (jsonify({"success": False, "error": "User not found"}), 404)
    post = Post(current_app.db, current_app.supabase).find_by_id(post_id)
    if not post:
        return None, (jsonify({"success": False, "error": "Post not found"}), 404)
    if str(post["user_id"]) != user_id:
        return None, (jsonify({"success": False, "error": "Only the author can change this post's photos"}), 403)
    return post, None


def visible_post(post_id, user_id):
    """The post if the user may see it (not in a hidden forum, nobody blocked), else None."""
    try:
        oid = ObjectId(post_id)
    except InvalidId:
        return None
    return current_app.db["posts"].find_one(
        {
            "_id": oid,
            "forum_id": {"$nin": hidden_forum_ids(current_app.db, user_id)},
            "user_id": hide_blocked(current_app.db, user_id),
        },
        {"_id": 1},
    )


@post_bp.route("/<post_id>/reaction", methods=["PUT"])
@jwt_required()
def react_to_post(post_id):
    """Set or change your reaction (one per account per post)."""
    try:
        user_id = get_user_id(get_jwt_identity())
        if not user_id:
            return jsonify({"success": False, "error": "User not found"}), 404
        reaction = str((request.get_json(silent=True) or {}).get("type") or "")
        if reaction not in REACTION_TYPES:
            return jsonify({"success": False, "error": "Unknown reaction"}), 400
        post = visible_post(post_id, user_id)
        if not post:
            return jsonify({"success": False, "error": "Post not found"}), 404
        counts, mine = PostReactions(current_app.db).react(post["_id"], ObjectId(user_id), reaction)
        return jsonify({"success": True, "data": {"reaction_counts": counts, "my_reaction": mine}})
    except Exception as e:
        current_app.logger.error(f"Error reacting to post: {str(e)}")
        return jsonify({"success": False, "error": "Error saving reaction"}), 500


@post_bp.route("/<post_id>/reaction", methods=["DELETE"])
@jwt_required()
def remove_post_reaction(post_id):
    try:
        user_id = get_user_id(get_jwt_identity())
        if not user_id:
            return jsonify({"success": False, "error": "User not found"}), 404
        post = visible_post(post_id, user_id)
        if not post:
            return jsonify({"success": False, "error": "Post not found"}), 404
        counts, mine = PostReactions(current_app.db).remove(post["_id"], ObjectId(user_id))
        return jsonify({"success": True, "data": {"reaction_counts": counts, "my_reaction": mine}})
    except Exception as e:
        current_app.logger.error(f"Error removing reaction: {str(e)}")
        return jsonify({"success": False, "error": "Error removing reaction"}), 500


@post_bp.route("/<post_id>/save", methods=["PUT", "DELETE"])
@jwt_required()
def save_post(post_id):
    """PUT bookmarks a post for the signed-in user, DELETE removes it."""
    try:
        user_id = get_user_id(get_jwt_identity())
        if not user_id:
            return jsonify({"success": False, "error": "User not found"}), 404
        saving = request.method == "PUT"
        # Removing works even if the channel has since become private.
        if saving and not visible_post(post_id, user_id):
            return jsonify({"success": False, "error": "Post not found"}), 404
        saved_posts = SavedPosts(current_app.db)
        change = saved_posts.save if saving else saved_posts.remove
        change(ObjectId(post_id), ObjectId(user_id))
        return jsonify({"success": True, "data": {"is_saved": saving}})
    except InvalidId:
        return jsonify({"success": False, "error": "Post not found"}), 404
    except Exception as e:
        current_app.logger.error(f"Error updating saved post: {str(e)}")
        return jsonify({"success": False, "error": "Error updating saved posts"}), 500


@post_bp.route("/saved", methods=["GET"])
@jwt_required()
def list_saved_posts():
    """The signed-in user's saved posts (that they may still see), latest save first."""
    try:
        page = max(int(request.args.get("page", 1)), 1)
        per_page = min(max(int(request.args.get("per_page", 20)), 1), 50)
        user_id = get_user_id(get_jwt_identity())
        if not user_id:
            return jsonify({"success": False, "error": "User not found"}), 404
        db = current_app.db
        saved_ids = SavedPosts(db).post_ids(ObjectId(user_id))
        visible = {
            p["_id"]
            for p in db["posts"].find(
                {
                    "_id": {"$in": saved_ids},
                    "forum_id": {"$nin": hidden_forum_ids(db, user_id)},
                    "user_id": hide_blocked(db, user_id),
                },
                {"_id": 1},
            )
        }
        ordered = [i for i in saved_ids if i in visible]
        page_ids = ordered[(page - 1) * per_page:page * per_page]
        posts = []
        if page_ids:
            posts, _ = Post(db, current_app.supabase).list_posts_with_authors(
                {"_id": {"$in": page_ids}}, per_page=per_page, include_forum=True, viewer_id=user_id,
            )
            posts.sort(key=lambda p: page_ids.index(p["_id"]))
        total = len(ordered)
        return jsonify({
            "success": True,
            "data": {
                "posts": serialize_mongo_doc(posts),
                "total": total,
                "page": page,
                "per_page": per_page,
                "total_pages": (total + per_page - 1) // per_page,
            },
        })
    except ValueError:
        return jsonify({"success": False, "error": "Invalid pagination parameters"}), 400
    except Exception as e:
        current_app.logger.error(f"Error listing saved posts: {str(e)}")
        return jsonify({"success": False, "error": "Error loading saved posts"}), 500


@post_bp.route("/<post_id>/images", methods=["POST"])
@jwt_required()
def upload_post_image(post_id):
    """Add a photo to a post (author only, up to MAX_POST_IMAGES)."""
    try:
        post, error_response = _own_post_or_error(post_id)
        if error_response:
            return error_response
        if len(post.get("images", [])) >= MAX_POST_IMAGES:
            return jsonify({"success": False, "error": f"A post can have up to {MAX_POST_IMAGES} photos"}), 400

        image, error = read_image_upload(request.files.get("file"), MAX_POST_IMAGE_BYTES)
        if error:
            return jsonify({"success": False, "error": error}), 400
        image_url = upload_image(POST_IMAGE_BUCKET, str(post["_id"]), "photo", image)

        # Re-check the limit atomically in case of parallel uploads.
        collection = Post(current_app.db, current_app.supabase).collection
        result = collection.update_one(
            {"_id": post["_id"], f"images.{MAX_POST_IMAGES - 1}": {"$exists": False}},
            {"$push": {"images": image_url}, "$set": {"updated_at": datetime.utcnow()}},
        )
        if result.modified_count == 0:
            remove_images(POST_IMAGE_BUCKET, [image_url])
            return jsonify({"success": False, "error": f"A post can have up to {MAX_POST_IMAGES} photos"}), 400

        update_shares(current_app.db, post["_id"])
        images = collection.find_one({"_id": post["_id"]}, {"images": 1}).get("images", [])
        return jsonify({"success": True, "image_url": image_url, "images": images}), 201

    except Exception as e:
        current_app.logger.error(f"Error uploading post image: {str(e)}")
        return jsonify({"success": False, "error": "Error uploading photo"}), 500


@post_bp.route("/<post_id>/images", methods=["DELETE"])
@jwt_required()
def delete_post_image(post_id):
    """Remove one photo from a post by its URL (author only)."""
    try:
        post, error_response = _own_post_or_error(post_id)
        if error_response:
            return error_response
        image_url = (request.get_json(silent=True) or {}).get("url")
        if not image_url or image_url not in post.get("images", []):
            return jsonify({"success": False, "error": "Photo not found on this post"}), 404

        collection = Post(current_app.db, current_app.supabase).collection
        collection.update_one(
            {"_id": post["_id"]},
            {"$pull": {"images": image_url}, "$set": {"updated_at": datetime.utcnow()}},
        )
        remove_images(POST_IMAGE_BUCKET, [image_url])
        update_shares(current_app.db, post["_id"])
        images = collection.find_one({"_id": post["_id"]}, {"images": 1}).get("images", [])
        return jsonify({"success": True, "images": images})

    except Exception as e:
        current_app.logger.error(f"Error removing post image: {str(e)}")
        return jsonify({"success": False, "error": "Error removing photo"}), 500


@post_bp.route("/tag/<path:tag>", methods=["GET"])
@jwt_required()
def posts_by_tag(tag):
    """All posts (the user may see) carrying a tag, newest first. Case-insensitive."""
    try:
        tag = tag.strip().lstrip("#")
        if not tag or len(tag) > 50:
            return jsonify({"success": False, "error": "Invalid tag"}), 400
        page = max(int(request.args.get("page", 1)), 1)
        per_page = min(max(int(request.args.get("per_page", 20)), 1), 50)
        user_id = get_user_id(get_jwt_identity())
        if not user_id:
            return jsonify({"success": False, "error": "User not found"}), 404

        query = {
            "tags_lower": tag.lower(),  # indexed exact match
            "forum_id": {"$nin": hidden_forum_ids(current_app.db, user_id)},
            "user_id": hide_blocked(current_app.db, user_id),
        }
        posts, total = Post(current_app.db, current_app.supabase).list_posts_with_authors(
            query, page=page, per_page=per_page, sort_field="created_at", include_forum=True,
            viewer_id=user_id,
        )
        return jsonify({
            "success": True,
            "data": {
                "tag": tag,
                "posts": serialize_mongo_doc(posts),
                "total": total,
                "page": page,
                "per_page": per_page,
                "total_pages": (total + per_page - 1) // per_page,
            },
        })
    except ValueError:
        return jsonify({"success": False, "error": "Invalid pagination parameters"}), 400
    except Exception as e:
        current_app.logger.error(f"Error listing posts by tag: {str(e)}")
        return jsonify({"success": False, "error": "Error loading tagged posts"}), 500


@post_bp.route("/user/<user_id>", methods=["GET"])
@jwt_required()
def posts_by_user(user_id):
    """A user's posts (that the viewer may see), newest first, for profiles."""
    try:
        page = max(int(request.args.get("page", 1)), 1)
        per_page = min(max(int(request.args.get("per_page", 20)), 1), 50)
        viewer_id = get_user_id(get_jwt_identity())
        if not viewer_id:
            return jsonify({"success": False, "error": "User not found"}), 404
        posts, total = Post(current_app.db, current_app.supabase).list_posts_with_authors(
            {
                "user_id": {"$eq": ObjectId(user_id), **hide_blocked(current_app.db, viewer_id)},
                "forum_id": {"$nin": hidden_forum_ids(current_app.db, viewer_id)},
            },
            page=page,
            per_page=per_page,
            sort_field="created_at",
            include_forum=True,
            viewer_id=viewer_id,
        )
        return jsonify({
            "success": True,
            "data": {
                "posts": serialize_mongo_doc(posts),
                "total": total,
                "page": page,
                "per_page": per_page,
                "total_pages": (total + per_page - 1) // per_page,
            },
        })
    except InvalidId:
        return jsonify({"success": False, "error": "User not found"}), 404
    except ValueError:
        return jsonify({"success": False, "error": "Invalid pagination parameters"}), 400
    except Exception as e:
        current_app.logger.error(f"Error listing user posts: {str(e)}")
        return jsonify({"success": False, "error": "Error loading posts"}), 500


@post_bp.route("/tags/popular", methods=["GET"])
@jwt_required()
def popular_tags():
    """Most used post tags (case-insensitive) among posts the user may see."""
    try:
        limit = min(max(int(request.args.get("limit", 12)), 1), 50)
        user_id = get_user_id(get_jwt_identity())
        if not user_id:
            return jsonify({"success": False, "error": "User not found"}), 404
        def compute():
            return list(Post(current_app.db, current_app.supabase).collection.aggregate([
                {"$match": {
                    "forum_id": {"$nin": hidden_forum_ids(current_app.db, user_id)},
                    "tags_lower.0": {"$exists": True},
                }},
                {"$unwind": "$tags_lower"},
                {"$set": {"tag": "$tags_lower"}},
                {"$match": {"tag": {"$ne": ""}}},
                {"$group": {"_id": "$tag", "count": {"$sum": 1}}},
                {"$sort": {"count": -1, "_id": 1}},
                {"$limit": limit},
            ]))

        tags = popular_tags_cache.get_or_set((user_id, limit), compute)
        return jsonify({
            "success": True,
            "data": {"tags": [{"tag": t["_id"], "count": t["count"]} for t in tags]},
        })
    except ValueError:
        return jsonify({"success": False, "error": "Invalid limit"}), 400
    except Exception as e:
        current_app.logger.error(f"Error loading popular tags: {str(e)}")
        return jsonify({"success": False, "error": "Error loading tags"}), 500


@post_bp.route("/feed", methods=["GET"])
@jwt_required()
def get_feed():
    """Home feed: posts in forums the user joined, posts by their friends and
    their own posts, newest first. Friends' posts in private forums the user
    isn't a member of are left out."""
    try:
        page = max(int(request.args.get("page", 1)), 1)
        per_page = min(max(int(request.args.get("per_page", 20)), 1), 50)

        user_id = get_user_id(get_jwt_identity())
        if not user_id:
            return jsonify({"success": False, "error": "User not found"}), 404

        db = current_app.db
        uid = ObjectId(user_id)

        def forum_access():
            # One query: forums the user joined plus forums whose posts must
            # stay hidden (inactive, or private and the user isn't a member).
            joined, hidden = [], []
            for f in db["forums"].find(
                {"$or": [
                    {"members.user_id": user_id},
                    {"visibility": ForumVisibility.PRIVATE.value},
                    {"status": {"$ne": ForumStatus.ACTIVE.value}},
                ]},
                {"status": 1, "is_member": {"$in": [user_id, {"$ifNull": ["$members.user_id", []]}]}},
            ):
                if f.get("status") != ForumStatus.ACTIVE.value:
                    hidden.append(f["_id"])
                elif f.get("is_member"):
                    joined.append(f["_id"])
                else:
                    hidden.append(f["_id"])
            return joined, hidden

        def friend_ids():
            ids = []
            for req in db["friend_requests"].find(
                {"$or": [{"sender_id": uid}, {"receiver_id": uid}], "status": RequestStatus.ACCEPTED.value},
                {"sender_id": 1, "receiver_id": 1},
            ):
                ids.append(req["receiver_id"] if req["sender_id"] == uid else req["sender_id"])
            return ids

        # Independent lookups: run them at the same time.
        with ThreadPoolExecutor(max_workers=2) as pool:
            access, friends_future = pool.submit(forum_access), pool.submit(friend_ids)
            joined, hidden = access.result()
            friends = friends_future.result()
        people = [ObjectId(user_id), *friends]

        query = {
            "$and": [
                {"$or": [{"forum_id": {"$in": joined}}, {"user_id": {"$in": people}}]},
                {"forum_id": {"$nin": hidden}},
                {"user_id": hide_blocked(db, user_id)},
            ]
        }
        post_model = Post(current_app.db, current_app.supabase)
        posts, total = post_model.list_posts_with_authors(
            query, page=page, per_page=per_page, sort_field="created_at", include_forum=True,
            viewer_id=user_id,
        )

        return jsonify({
            "success": True,
            "data": {
                "posts": serialize_mongo_doc(posts),
                "total": total,
                "page": page,
                "per_page": per_page,
                "total_pages": (total + per_page - 1) // per_page,
                "sources": {"forums": len(joined), "friends": len(friends)},
            },
        })

    except ValueError:
        return jsonify({"success": False, "error": "Invalid pagination parameters"}), 400
    except Exception as e:
        current_app.logger.error(f"Error building feed: {str(e)}")
        return jsonify({"success": False, "error": "Error loading your feed"}), 500


@post_bp.route("/forum/<forum_id>", methods=["GET"])
def list_forum_posts(forum_id):
    """Get posts for a forum with pagination"""
    try:
        page = int(request.args.get("page", 1))
        per_page = min(int(request.args.get("per_page", 20)), 50)
        post_type = request.args.get("type")

        # Validate post type if provided
        if post_type and post_type not in [t.value for t in PostType]:
            return jsonify({
                "success": False,
                "error": "Invalid post type",
                "details": f"Type must be one of: {', '.join(t.value for t in PostType)}"
            }), 400

        # Optional sign-in: private channels only list posts for members.
        try:
            verify_jwt_in_request(optional=True)
            identity = get_jwt_identity()
        except Exception:  # invalid/expired token: treat as signed out
            identity = None
        viewer_id = get_user_id(identity) if identity else None
        forum = current_app.db["forums"].find_one(
            {"_id": ObjectId(forum_id)}, {"visibility": 1, "status": 1, "members.user_id": 1}
        )
        if not forum or forum.get("status") != ForumStatus.ACTIVE.value or (
            forum.get("visibility") == ForumVisibility.PRIVATE.value
            and not any(m.get("user_id") == viewer_id for m in forum.get("members", []))
        ):
            return jsonify({"success": False, "error": "Forum not found"}), 404

        query = {"forum_id": ObjectId(forum_id), "user_id": hide_blocked(current_app.db, viewer_id)}
        if post_type:
            query["type"] = post_type
        post_model = Post(current_app.db, current_app.supabase)
        posts, total = post_model.list_posts_with_authors(
            query, page=page, per_page=per_page, viewer_id=viewer_id
        )

        # Serialize the posts data
        serialized_posts = serialize_mongo_doc(posts)

        return jsonify({
            "success": True,
            "data": {
                "posts": serialized_posts,
                "total": total,
                "page": page,
                "per_page": per_page,
                "total_pages": (total + per_page - 1) // per_page
            }
        })

    except InvalidId:
        return jsonify({"success": False, "error": "Invalid forum id"}), 400
    except ValueError as e:
        return jsonify({
            "success": False,
            "error": "Invalid pagination parameters",
            "details": str(e)
        }), 400
    except Exception as e:
        current_app.logger.error(f"Error listing posts: {str(e)}")
        return jsonify({
            "success": False,
            "error": "Error retrieving posts",
            "details": str(e)
        }), 500

# Error handlers
@post_bp.errorhandler(400)
def handle_bad_request(e):
    return jsonify({"error": "Bad Request", "message": str(e)}), 400


@post_bp.errorhandler(401)
def handle_unauthorized(_e):
    return jsonify({"error": "Unauthorized", "message": "Authentication required"}), 401


@post_bp.errorhandler(403)
def handle_forbidden(_e):
    return jsonify({"error": "Forbidden", "message": "Insufficient permissions"}), 403


@post_bp.errorhandler(404)
def handle_not_found(e):
    return jsonify({"error": "Not Found", "message": str(e)}), 404


@post_bp.errorhandler(500)
def handle_server_error(e):
    current_app.logger.error(f"Server error: {str(e)}")
    return jsonify({
        "error": "Internal Server Error",
        "message": "An unexpected error occurred"
    }), 500
