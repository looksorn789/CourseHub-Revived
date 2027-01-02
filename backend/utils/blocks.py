"""Blocking. It works both ways: neither person sees the other's posts,
comments or profile, finds them in search, or can message or befriend them.

Only the person who blocked can undo it, and nobody is told they were blocked.
Group chats are left alone: both stay in the groups they already share.

Anything new that shows or reaches another person must check blocked_ids.
"""
from datetime import datetime

from bson import ObjectId

_prepared_dbs = set()


def blocked_ids(db, user_id) -> set:
    """Everyone hidden from this user: people they blocked or who blocked them."""
    if not user_id:
        return set()  # signed out
    me = ObjectId(user_id)
    return {
        b["blocked"] if b["blocker"] == me else b["blocker"]
        for b in db["blocks"].find({"$or": [{"blocker": me}, {"blocked": me}]}, {"blocker": 1, "blocked": 1})
    }


def hide_blocked(db, user_id) -> dict:
    """Query condition for a user_id field: not written by anyone blocked."""
    return {"$nin": list(blocked_ids(db, user_id))}


def is_chat_blocked(db, conversation, user_id) -> bool:
    """One-to-one chats stay readable after a block, but nothing can be sent."""
    return conversation.get("type") == "direct" and bool(
        blocked_ids(db, user_id) & set(conversation["participants"])
    )


def block(db, user_id, other_id) -> None:
    """Also ends a friendship and withdraws friend requests either way."""
    blocks = db["blocks"]
    if db.name not in _prepared_dbs:
        blocks.create_index([("blocker", 1), ("blocked", 1)], unique=True)
        blocks.create_index("blocked")
        _prepared_dbs.add(db.name)
    me, other = ObjectId(user_id), ObjectId(other_id)
    blocks.update_one(
        {"blocker": me, "blocked": other}, {"$setOnInsert": {"created_at": datetime.utcnow()}}, upsert=True
    )
    db["friend_requests"].delete_many({"$or": [
        {"sender_id": me, "receiver_id": other}, {"sender_id": other, "receiver_id": me},
    ]})


def unblock(db, user_id, other_id) -> None:
    db["blocks"].delete_one({"blocker": ObjectId(user_id), "blocked": ObjectId(other_id)})


def blocked_by(db, user_id) -> list:
    """The people this user blocked, latest first."""
    rows = db["blocks"].find({"blocker": ObjectId(user_id)}).sort("created_at", -1)
    return [row["blocked"] for row in rows]
