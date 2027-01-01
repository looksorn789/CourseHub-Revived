"""What each account has spent on CourseAi, and its limit.

To give someone more, run this in the backend folder (here, 10 dollars more):
    python -m ai.credits their_username 10
"""
import sys
from datetime import datetime, timedelta

from bson import ObjectId
from flask import current_app
from pymongo.errors import DuplicateKeyError

INQUIRY_EVERY = timedelta(days=1)

# Claude Haiku 5.5, dollars per token. Long prompts cost five times as much.
INPUT, OUTPUT = 0.10 / 1_000_000, 0.50 / 1_000_000
CACHE_WRITE, CACHE_READ = INPUT * 1.25, INPUT * 0.1
LONG_PROMPT = 100_000


def cost(usage) -> float:
    written, read = usage.cache_creation_input_tokens or 0, usage.cache_read_input_tokens or 0
    dollars = (usage.input_tokens * INPUT + written * CACHE_WRITE + read * CACHE_READ
               + usage.output_tokens * OUTPUT)
    return dollars * 5 if usage.input_tokens + written + read > LONG_PROMPT else dollars


def spend(db, user_id, dollars) -> None:
    db["ai_credits"].update_one({"_id": ObjectId(user_id)}, {"$inc": {"spent": dollars}}, upsert=True)


def status(db, user_id) -> dict:
    account = db["ai_credits"].find_one({"_id": ObjectId(user_id)}) or {}
    spent = account.get("spent", 0)
    asked = account.get("inquiry_at")
    return {
        "spent": spent,
        "out": spent >= current_app.config["AI_CREDIT_PER_USER"] + account.get("extra", 0),
        "inquiry_sent": bool(asked and asked > datetime.utcnow() - INQUIRY_EVERY),
    }


def start_inquiry(db, user_id) -> bool:
    """False if they already asked today. One step, so a double click sends one email."""
    now = datetime.utcnow()
    try:
        db["ai_credits"].update_one(
            {"_id": ObjectId(user_id), "inquiry_at": {"$not": {"$gt": now - INQUIRY_EVERY}}},
            {"$set": {"inquiry_at": now}},
            upsert=True,
        )
    except DuplicateKeyError:  # it exists, but they asked recently
        return False
    return True


def undo_inquiry(db, user_id) -> None:
    db["ai_credits"].update_one({"_id": ObjectId(user_id)}, {"$unset": {"inquiry_at": ""}})


def add_credit(db, username, dollars) -> bool:
    """False if there's no such user."""
    user = db["users"].find_one({"username": username}, {"_id": 1})
    if not user:
        return False
    db["ai_credits"].update_one(
        {"_id": user["_id"]}, {"$inc": {"extra": dollars}, "$unset": {"inquiry_at": ""}}, upsert=True
    )
    return True


if __name__ == "__main__":
    from pymongo import MongoClient

    from config import Config

    if len(sys.argv) != 3:
        sys.exit(__doc__)
    added = add_credit(MongoClient(Config.MONGO_URI).get_default_database(), sys.argv[1], float(sys.argv[2]))
    print("Done." if added else "There's no user with that username.")
