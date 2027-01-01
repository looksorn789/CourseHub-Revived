"""Saved CourseAi chats (one per user) and the daily message count.

Only what was said is kept, not what was looked up. Chats disappear a day
after their last message, and with the account (utils/account_deletion.py).
"""
from datetime import datetime, timedelta

from bson import ObjectId

MAX_TURNS = 12  # remembered messages; even, so a chat starts with a question
KEEP = timedelta(days=1)


def init_chat_store(db) -> None:
    """MongoDB deletes the documents itself once they're this old."""
    db["ai_chats"].create_index("updated_at", expireAfterSeconds=int(KEEP.total_seconds()))
    db["ai_usage"].create_index("created_at", expireAfterSeconds=int(2 * KEEP.total_seconds()))


def load_turns(db, user_id) -> list:
    """[{role, text, buttons}], oldest first."""
    chat = db["ai_chats"].find_one(
        # MongoDB can be a little late deleting, so check the age as well.
        {"_id": ObjectId(user_id), "updated_at": {"$gt": datetime.utcnow() - KEEP}}
    )
    return chat["turns"] if chat else []


def save_turns(db, user_id, turns) -> None:
    db["ai_chats"].update_one(
        {"_id": ObjectId(user_id)},
        {"$set": {"turns": turns[-MAX_TURNS:], "updated_at": datetime.utcnow()}},
        upsert=True,
    )


def clear_turns(db, user_id) -> None:
    db["ai_chats"].delete_one({"_id": ObjectId(user_id)})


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
