"""Reporting posts and blocking people."""
from datetime import datetime

from bson import ObjectId
from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required

from chat_socket import conversation_room, socketio
from routes.post import visible_post
from utils.auth_security import AttemptLimiter
from utils.blocks import block, blocked_by, unblock
from utils.helpers import get_user_id, serialize_mongo_doc
from utils.mailer import send_email
from utils.privacy import BASIC_FIELDS

safety_bp = Blueprint("safety_bp", __name__)

# The same list as in frontend/src/components/posts/ReportDialog.js.
REASONS = {
    "spam": "Spam or scam",
    "harassment": "Harassment or bullying",
    "inappropriate": "Inappropriate or harmful content",
    "cheating": "Cheating or sharing exam answers",
    "other": "Something else",
}
MAX_DETAILS = 500
hourly_reports = AttemptLimiter(limit=10, window=60 * 60)


def _error(message, status):
    return jsonify({"error": message, "message": message}), status


def _email_report(recipient, post, report, reporter):
    db = current_app.db
    author = db["users"].find_one({"_id": post["user_id"]}, {"username": 1}) or {}
    forum = db["forums"].find_one({"_id": post["forum_id"]}, {"slug": 1}) or {}
    link = f"{(current_app.config['FRONTEND_URL'] or '').rstrip('/')}/channel/{forum.get('slug')}?post={post['_id']}"
    send_email(
        recipient,
        f"Post reported: {REASONS[report['reason']]}",
        f"{reporter['username']} reported a post by {author.get('username')}.\n\n"
        f"Reason: {REASONS[report['reason']]}\n"
        f"Details: {report['details'] or '(none)'}\n\n"
        f"Title: {post.get('title')}\n"
        f"Text: {(post.get('content') or '')[:2000]}\n"
        f"Photos: {', '.join(post.get('images') or []) or '(none)'}\n"
        f"Link: {link}\n"
        f"Post id: {post['_id']}\n\n"
        "Reply to this email to answer the person who reported it.\n",
        reply_to=reporter["email"],
    )


@safety_bp.route("/reports", methods=["POST"])
@jwt_required()
def report_post():
    """Emails us the post. Only says it worked if the email was sent."""
    user_id = get_user_id(get_jwt_identity())
    if not user_id:
        return _error("User not found", 404)
    data = request.get_json(silent=True)
    data = data if isinstance(data, dict) else {}
    reason, details = data.get("reason"), data.get("details") or ""
    if not isinstance(reason, str) or reason not in REASONS:
        return _error("Choose a reason", 400)
    if not isinstance(details, str) or len(details) > MAX_DETAILS:
        return _error(f"Details can be up to {MAX_DETAILS} characters", 400)
    db = current_app.db
    found = visible_post(str(data.get("post_id")), user_id)
    post = found and db["posts"].find_one({"_id": found["_id"]})
    if not post:
        return _error("Post not found", 404)
    if str(post["user_id"]) == user_id:
        return _error("You can't report your own post", 400)
    recipient = current_app.config["REPORT_EMAIL"]
    if not recipient:
        return _error("Reports aren't available yet. Please try again later.", 503)

    once = {"post_id": post["_id"], "reporter_id": ObjectId(user_id)}
    if db["reports"].find_one(once, {"_id": 1}):
        return jsonify({"success": True})  # we already have it
    if not hourly_reports.allow(user_id):
        return _error("You've sent a lot of reports. Please try again later.", 429)
    report = {"reason": reason, "details": details.strip()}
    try:
        reporter = db["users"].find_one({"_id": ObjectId(user_id)}, {"username": 1, "email": 1})
        _email_report(recipient, post, report, reporter)
    except Exception as e:  # pylint: disable=broad-exception-caught
        current_app.logger.error(f"Report email: {type(e).__name__}")
        hourly_reports.undo(user_id)
        return _error("We couldn't send your report. Please try again in a moment.", 502)
    db["reports"].update_one(
        once, {"$set": {**report, "author_id": post["user_id"], "created_at": datetime.utcnow()}}, upsert=True
    )
    return jsonify({"success": True}), 201


@safety_bp.route("/blocks", methods=["GET"])
@jwt_required()
def list_blocked():
    """The people you blocked. Not who blocked you: that stays private."""
    user_id = get_user_id(get_jwt_identity())
    if not user_id:
        return _error("User not found", 404)
    ids = blocked_by(current_app.db, user_id)
    fields = {"username": 1, **{f"profile.{field}": 1 for field in BASIC_FIELDS}}
    people = {u["_id"]: u for u in current_app.db["users"].find({"_id": {"$in": ids}}, fields)}
    return jsonify({"people": serialize_mongo_doc([people[i] for i in ids if i in people])})


@safety_bp.route("/blocks/<other_id>", methods=["PUT", "DELETE"])
@jwt_required()
def change_block(other_id):
    """PUT blocks someone, DELETE unblocks them. Both can be repeated."""
    db = current_app.db
    user_id = get_user_id(get_jwt_identity())
    if not user_id or not ObjectId.is_valid(other_id):
        return _error("User not found", 404)
    if request.method == "DELETE":
        unblock(db, user_id, other_id)
        return jsonify({"blocked": False})
    if other_id == user_id:
        return _error("You can't block yourself", 400)
    if not db["users"].find_one({"_id": ObjectId(other_id)}, {"_id": 1}):
        return _error("User not found", 404)
    block(db, user_id, other_id)
    # Stops "typing…" in a chat they both have open.
    chat = {"type": "direct", "participants": {"$all": [ObjectId(user_id), ObjectId(other_id)]}}
    for conversation in db["conversations"].find(chat, {"_id": 1}):
        socketio.close_room(conversation_room(conversation["_id"]))
    return jsonify({"blocked": True})
