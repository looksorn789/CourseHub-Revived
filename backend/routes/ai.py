"""CourseAi chat. The rules it must follow are in ai/RULES.md."""
import anthropic
from bson import ObjectId
from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required

from ai import assistant, chat_store, credits  # pylint: disable=redefined-builtin
from utils.helpers import get_user_id
from utils.mailer import send_email

ai_bp = Blueprint("ai_bp", __name__)

MAX_MESSAGE = 2000


@ai_bp.route("/chat", methods=["GET"])
@jwt_required()
def get_chat():
    """Your chat so far, and whether CourseAi is switched on."""
    user_id = get_user_id(get_jwt_identity())
    if not user_id:
        return jsonify({"error": "User not found"}), 404
    credit = credits.status(current_app.db, user_id)
    return jsonify({
        "out_of_credits": credit["out"],
        "inquiry_sent": credit["inquiry_sent"],
        "enabled": bool(current_app.config["ANTHROPIC_API_KEY"]),
        "turns": chat_store.load_turns(current_app.db, user_id),
    })


@ai_bp.route("/chat", methods=["DELETE"])
@jwt_required()
def clear_chat():
    user_id = get_user_id(get_jwt_identity())
    if not user_id:
        return jsonify({"error": "User not found"}), 404
    chat_store.clear_turns(current_app.db, user_id)
    return jsonify({"success": True})


def _refusal(user_id, message):
    """(error, status) if this message can't be answered now, else None."""
    if not current_app.config["ANTHROPIC_API_KEY"]:
        return "CourseAi isn't available yet.", 503
    if not isinstance(message, str) or not message.strip():
        return "Write a message first.", 400
    if len(message) > MAX_MESSAGE:
        return f"Please keep messages under {MAX_MESSAGE} characters.", 400
    if credits.status(current_app.db, user_id)["out"]:
        return "You have run out of AI credits.", 402
    if not assistant.hourly_messages.allow(user_id):
        return "You've asked a lot this hour. Please try again a bit later.", 429
    if chat_store.count_message_today(current_app.db) > current_app.config["AI_DAILY_LIMIT"]:
        return "CourseAi has reached its limit for today. Please come back tomorrow.", 429
    return None


@ai_bp.route("/chat", methods=["POST"])
@jwt_required()
def ask():
    """Body: {"message"}. Anything else in it is ignored."""
    user_id = get_user_id(get_jwt_identity())
    if not user_id:
        return jsonify({"error": "User not found"}), 404
    body = request.get_json(silent=True)
    message = body.get("message") if isinstance(body, dict) else None
    refusal = _refusal(user_id, message)
    if refusal:
        return jsonify({"message": refusal[0], "code": "out_of_credits" if refusal[1] == 402 else None}), refusal[1]
    if not assistant.answering.acquire(blocking=False):  # pylint: disable=consider-using-with
        return jsonify({"message": "CourseAi is busy. Please try again in a moment."}), 503

    db = current_app.db
    try:
        turns = chat_store.load_turns(db, user_id)
        answer = assistant.answer_question(db, user_id, turns, message.strip())
    except anthropic.AnthropicError as e:
        # Only the type and id: the details can quote the message.
        current_app.logger.error(f"CourseAi: {type(e).__name__} {getattr(e, 'request_id', None)}")
        return jsonify({"message": "CourseAi can't answer right now. Please try again in a moment."}), 502
    finally:
        assistant.answering.release()
    chat_store.save_turns(db, user_id, [
        *turns,
        {"role": "user", "text": message.strip()},
        {"role": "assistant", "text": answer["reply"], "buttons": answer["buttons"]},
    ])
    return jsonify(answer)


@ai_bp.route("/inquiry", methods=["POST"])
@jwt_required()
def request_credits():
    """Emails us that this user wants more credits. Takes nothing from the browser."""
    user_id = get_user_id(get_jwt_identity())
    if not user_id:
        return jsonify({"error": "User not found"}), 404
    db = current_app.db
    recipient = current_app.config["AI_INQUIRY_EMAIL"]
    credit = credits.status(db, user_id)
    if not credit["out"]:
        return jsonify({"message": "You still have AI credits left."}), 400
    if not recipient:
        return jsonify({"message": "Requests aren't available yet. Please try again later."}), 503
    if not credits.start_inquiry(db, user_id):
        return jsonify({"success": True})  # we already have today's request

    user = db["users"].find_one({"_id": ObjectId(user_id)}, {"username": 1, "email": 1})
    try:
        send_email(
            recipient,
            f"CourseAi credits requested by {user['username']}",
            f"{user['username']} ({user['email']}) has used all of their CourseAi credits "
            f"(${credit['spent']:.2f}) and would like the plan for $10 a month.\n\n"
            "Reply to this email to answer them. After they've paid, add their credits by running "
            f"this in the backend folder:\n\npython -m ai.credits {user['username']} 10\n",
            reply_to=user["email"],
        )
    except Exception as e:  # pylint: disable=broad-exception-caught
        current_app.logger.error(f"CourseAi inquiry email: {type(e).__name__}")
        credits.undo_inquiry(db, user_id)
        return jsonify({"message": "We couldn't send your inquiry. Please try again in a moment."}), 502
    return jsonify({"success": True})
