"""Saved CourseAi chats and the daily message count.

Only what was said is kept, not what was looked up. Chats disappear 30 days
after their last message, and with the account (utils/account_deletion.py).
Every function takes the owner, so nobody can reach someone else's chat.
"""
from datetime import datetime, timedelta

from bson import ObjectId
from bson.errors import InvalidId

MAX_TURNS = 12  # messages sent to the AI; even, so they start with a question
MAX_SAVED = 100  # messages kept in a chat; even too
MAX_CHATS = 30  # per person
MAX_TITLE = 80
KEEP = timedelta(days=30)


def init_chat_store(db) -> None:
    """MongoDB deletes the documents itself once they're this old."""
    db["ai_conversations"].create_index("updated_at", expireAfterSeconds=int(KEEP.total_seconds()))
    db["ai_conversations"].create_index([("user_id", 1), ("updated_at", -1)])
    db["ai_usage"].create_index("created_at", expireAfterSeconds=2 * 24 * 60 * 60)


def _owned(user_id, chat_id) -> dict:
    """Matches this chat if it's theirs. Raises InvalidId or TypeError for a made-up id."""
    return {"_id": ObjectId(chat_id), "user_id": ObjectId(user_id)}


def _summary(chat) -> dict:
    return {"id": str(chat["_id"]), "title": chat["title"], "updated_at": chat["updated_at"].isoformat() + "Z"}


def list_chats(db, user_id) -> list:
    """[{id, title, updated_at}], newest first."""
    # MongoDB can be a little late deleting, so check the age as well.
    chats = db["ai_conversations"].find(
        {"user_id": ObjectId(user_id), "updated_at": {"$gt": datetime.utcnow() - KEEP}}, {"turns": 0},
    ).sort([("updated_at", -1), ("_id", -1)]).limit(MAX_CHATS)
    return [_summary(chat) for chat in chats]


def load_turns(db, user_id, chat_id):
    """[{role, text, buttons}], oldest first. None if they have no such chat."""
    try:
        owned = _owned(user_id, chat_id)
    except (InvalidId, TypeError):
        return None
    chat = db["ai_conversations"].find_one({**owned, "updated_at": {"$gt": datetime.utcnow() - KEEP}})
    return chat["turns"] if chat else None


def save_turns(db, user_id, chat_id, turns):
    """Adds to a chat, or starts one without a chat_id. Returns its summary,
    or None if it was deleted in the meantime."""
    chats = db["ai_conversations"]
    now = datetime.utcnow()
    if chat_id is not None:
        chat = chats.find_one_and_update(
            _owned(user_id, chat_id),
            {"$push": {"turns": {"$each": turns, "$slice": -MAX_SAVED}}, "$set": {"updated_at": now}},
            return_document=True,
        )
        return _summary(chat) if chat else None

    title = turns[0]["text"].splitlines()[0].strip()
    chat = {
        "user_id": ObjectId(user_id),
        "title": title if len(title) <= MAX_TITLE else title[:MAX_TITLE - 1].rstrip() + "…",
        "turns": turns,
        "updated_at": now,
    }
    chats.insert_one(chat)
    newest_first = chats.find({"user_id": chat["user_id"]}, {"_id": 1}).sort([("updated_at", -1), ("_id", -1)])
    chats.delete_many({"_id": {"$in": [old["_id"] for old in list(newest_first)[MAX_CHATS:]]}})
    return _summary(chat)


def delete_chat(db, user_id, chat_id) -> None:
    try:
        db["ai_conversations"].delete_one(_owned(user_id, chat_id))
    except (InvalidId, TypeError):
        pass


def delete_chats(db, user_id) -> None:
    db["ai_conversations"].delete_many({"user_id": ObjectId(user_id)})


def count_message_today(db) -> int:
    """Count a message and return today's total for the whole site. Kept in
    the database so that a restart doesn't reset it."""
    now = datetime.utcnow()
    return db["ai_usage"].find_one_and_update(
        {"_id": now.date().isoformat()},
        {"$inc": {"messages": 1}, "$setOnInsert": {"created_at": now}},
        upsert=True,
        return_document=True,
    )["messages"]
