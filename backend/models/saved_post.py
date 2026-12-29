"""Posts a user has bookmarked (private to them)."""
from datetime import datetime
from typing import List

from bson import ObjectId
from pymongo import ASCENDING, DESCENDING, IndexModel
from pymongo.errors import DuplicateKeyError


class SavedPosts:
    """One document per user and post in ``saved_posts``."""

    _prepared_dbs = set()

    def __init__(self, db):
        self.collection = db["saved_posts"]
        if db.name not in SavedPosts._prepared_dbs:
            self.collection.create_indexes([
                IndexModel([("post_id", ASCENDING), ("user_id", ASCENDING)], unique=True),
                IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)]),
            ])
            SavedPosts._prepared_dbs.add(db.name)

    def save(self, post_id: ObjectId, user_id: ObjectId) -> None:
        """Saving twice keeps the first save."""
        try:
            self.collection.update_one(
                {"post_id": post_id, "user_id": user_id},
                {"$setOnInsert": {"created_at": datetime.utcnow()}},
                upsert=True,
            )
        except DuplicateKeyError:
            pass  # a double click saved it at the same moment

    def remove(self, post_id: ObjectId, user_id: ObjectId) -> None:
        self.collection.delete_one({"post_id": post_id, "user_id": user_id})

    def post_ids(self, user_id: ObjectId) -> List[ObjectId]:
        """Most recently saved first."""
        rows = self.collection.find({"user_id": user_id}, {"post_id": 1}).sort(
            [("created_at", DESCENDING), ("_id", DESCENDING)]
        )
        return [r["post_id"] for r in rows]

    def delete_for_post(self, post_id: ObjectId) -> None:
        self.collection.delete_many({"post_id": post_id})
