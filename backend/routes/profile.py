from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import jwt_required, get_jwt_identity
from models.user import UserModel
from utils.blocks import blocked_ids
from utils.helpers import get_user_id, serialize_mongo_doc
from utils.privacy import (
    clean_settings,
    friend_ids,
    people_search_query,
    person,
    privacy_settings,
    visible_profile,
)

profile_bp = Blueprint('profile_bp', __name__)


def handle_error(e: Exception, message: str = "An error occurred"):
    """Centralized error handling"""
    current_app.logger.error(f"{message}: {str(e)}")
    return jsonify({"error": message, "details": str(e)}), 500


@profile_bp.route("", methods=["POST"])
@profile_bp.route("/", methods=["POST"])
@jwt_required()
def create_profile():
    """Create initial user profile"""
    try:
        user_id = get_jwt_identity()
        profile_data = request.get_json()

        if not profile_data:
            return (
                jsonify(
                    {"error": "No data provided", "details": "Request body is empty"}
                ),
                400,
            )

        user_model = UserModel(current_app.db, current_app.supabase)

        # Check existing profile
        existing_user = user_model.get_user_by_supabase_id(user_id)
        if existing_user and existing_user.get("profile_completed"):
            return (
                jsonify(
                    {
                        "message": "Profile already exists",
                        "profile_completed": True,
                        "user": existing_user,
                    }
                ),
                200,
            )

        # Create profile
        success, error = user_model.create_initial_profile(user_id, profile_data)

        if error:
            return (
                jsonify({"error": "Failed to create profile", "details": str(error)}),
                400,
            )

        return (
            jsonify(
                {
                    "message": "Profile created successfully",
                    "success": True,
                    "data": success,
                }
            ),
            201,
        )

    except Exception as e:
        return handle_error(e, "Error creating profile")


@profile_bp.route("/user", methods=["GET"])
@jwt_required()
def get_user_profile():
    """Get user profile"""
    try:
        user_id = get_jwt_identity()
        user_model = UserModel(current_app.db, current_app.supabase)
        user_data = user_model.get_user_by_supabase_id(user_id)

        if not user_data:
            return (
                jsonify(
                    {
                        "error": "User not found",
                        "details": "No user found with the provided ID",
                    }
                ),
                404,
            )

        response_data = {
            "_id": str(user_data["_id"]),
            "email": user_data.get("email"),
            "username": user_data.get("username"),
            "profile": user_data.get("profile", {}),
            "profileCompleted": user_data.get("profile_completed", False),
            "privacy": privacy_settings(user_data),
        }

        return jsonify(response_data), 200

    except Exception as e:
        return handle_error(e, "Error retrieving user profile")

def _profile_response(user):
    """Someone's profile, limited to what the signed-in user may see."""
    viewer_id = get_user_id(get_jwt_identity())
    if not user or not viewer_id or user["_id"] in blocked_ids(current_app.db, viewer_id):
        return jsonify({"error": "User not found"}), 404
    return jsonify({
        "_id": str(user["_id"]),
        "username": user.get("username"),
        "deleted": bool(user.get("deleted")),
        "profile": visible_profile(user, viewer_id, friend_ids(current_app.db, viewer_id)),
    }), 200


@profile_bp.route("/user/<user_id>", methods=["GET"])
@jwt_required()
def get_user_by_id(user_id):
    """Get user profile by ID"""
    try:
        return _profile_response(UserModel(current_app.db, current_app.supabase).find_by_id(user_id))
    except Exception as e:
        return handle_error(e, "Error retrieving user profile")


@profile_bp.route("/user/username/<username>", methods=["GET"])
@jwt_required()
def get_user_by_username(username):
    """Get user profile by username"""
    try:
        return _profile_response(UserModel(current_app.db, current_app.supabase).find_by_username(username))
    except Exception as e:
        return handle_error(e, "Error retrieving user profile")


@profile_bp.route("/privacy", methods=["PATCH"])
@jwt_required()
def update_privacy():
    """Change who can see parts of your profile. Returns all settings."""
    try:
        settings, error = clean_settings(request.get_json(silent=True))
        if error:
            return jsonify({"error": error}), 400
        user = current_app.db["users"].find_one_and_update(
            {"supabase_id": get_jwt_identity()},
            {"$set": {f"privacy.{key}": value for key, value in settings.items()}},
            projection={"privacy": 1},
            return_document=True,
        )
        if not user:
            return jsonify({"error": "User not found"}), 404
        return jsonify({"privacy": privacy_settings(user)}), 200
    except Exception as e:
        return handle_error(e, "Error saving privacy settings")


@profile_bp.route("/user", methods=["PUT", "PATCH"])
@jwt_required()
def update_user_profile():
    """Update user profile"""
    try:
        user_id = get_jwt_identity()
        user_model = UserModel(current_app.db, current_app.supabase)
        request_data = request.get_json()

        if not request_data:
            return (
                jsonify(
                    {"error": "Invalid request", "details": "Request body is empty"}
                ),
                400,
            )

        profile_data = request_data.get("profile", {})
        if not profile_data and any(
            key in request_data for key in UserModel.PROFILE_FIELDS
        ):
            profile_data = request_data

        email = request_data.get("email")
        username = request_data.get("username")

        if not any([profile_data, email, username]):
            return (
                jsonify(
                    {
                        "error": "No update data provided",
                        "details": "No valid fields found in request",
                    }
                ),
                400,
            )

        # Update profile
        updated_data, error = user_model.update_user_profile(
            user_id, profile_data, email, username
        )

        if error:
            return jsonify({"error": error}), 400

        return (
            jsonify({"message": "Profile updated successfully", "data": updated_data}),
            200,
        )

    except Exception as e:
        return handle_error(e, "Error updating user profile")

@profile_bp.route("/users/search", methods=["GET"])
@jwt_required()
def search_users():
    """Search users by name, username, school, or major"""
    try:
        query = request.args.get('q', '').strip()[:100]
        if not query:
            return jsonify({
                "success": False,
                "error": "Search query is required"
            }), 400

        viewer_id = get_user_id(get_jwt_identity())
        if not viewer_id:
            return jsonify({"success": False, "error": "User not found"}), 404
        db = current_app.db
        friends = friend_ids(db, viewer_id)
        found = db["users"].find(people_search_query(query, viewer_id, friends, blocked_ids(db, viewer_id))).limit(20)
        return jsonify({
            "success": True,
            "data": serialize_mongo_doc([person(user, viewer_id, friends) for user in found])
        })

    except Exception as e:
        return handle_error(e, "Error searching users")


# Error handlers
@profile_bp.errorhandler(400)
def handle_bad_request(e):
    return jsonify({"error": "Bad Request", "details": str(e)}), 400


@profile_bp.errorhandler(401)
def handle_unauthorized(e):
    return jsonify({"error": "Unauthorized", "details": f"Authentication required, details: {str(e)}"}), 401


@profile_bp.errorhandler(404)
def handle_not_found(e):
    return jsonify({"error": "Not Found", "details": str(e)}), 404


@profile_bp.errorhandler(500)
def handle_server_error(e):
    current_app.logger.error(f"Server error: {str(e)}")
    return (
        jsonify(
            {
                "error": "Internal Server Error",
                "details": "An unexpected error occurred",
            }
        ),
        500,
    )
