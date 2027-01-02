"""Erase everything a person has on CourseHub (used by "Delete account").

Every step can be repeated, and the user document isn't touched here: the
caller deletes it last. So if something fails halfway, nothing is lost track
of and running it again finishes the job.

Anything new that stores a user id must be added here.
"""
from bson import ObjectId

from models.forum import ForumRole
from models.post_reaction import PostReactions
from utils.chat_files import CHAT_BUCKET, attachment_paths
from utils.cleanup import delete_channel, delete_comments, delete_posts, refresh_last_message, remove_files


def _ids(collection, query) -> list:
    return [d["_id"] for d in collection.find(query, {"_id": 1})]


def _delete_messages(db, query) -> None:
    files = [
        path
        for m in db["messages"].find({**query, "attachments": {"$exists": True}}, {"attachments": 1})
        for path in attachment_paths(m["attachments"])
    ]
    remove_files(CHAT_BUCKET, files)
    db["messages"].delete_many(query)


def _leave_channels(db, user_id: str) -> None:
    """Channels with other members get a new owner; empty ones are deleted."""
    forums = db["forums"]
    rank = {ForumRole.ADMIN.value: 0, ForumRole.MODERATOR.value: 1}
    for forum in list(forums.find({"creator_id": user_id})):
        others = [m for m in forum.get("members", []) if m.get("user_id") != user_id]
        if others:
            # Members are in joining order, so ties go to the longest-standing.
            heir = min(others, key=lambda m: rank.get(m.get("role"), 2))["user_id"]
            forums.update_one(
                {"_id": forum["_id"], "members.user_id": heir},
                {"$set": {"creator_id": heir, "members.$.role": ForumRole.ADMIN.value}},
            )
            continue
        delete_channel(db, forum)
    forums.update_many(
        {"members.user_id": user_id},
        {"$pull": {"members": {"user_id": user_id}}, "$inc": {"member_count": -1}},
    )


def _leave_chats(db, me: ObjectId) -> None:
    """One-to-one chats go completely; groups carry on without the person."""
    conversations = db["conversations"]
    direct = _ids(conversations, {"participants": me, "type": "direct"})
    # A group nobody else is in (sizes are small, so check them here).
    groups = list(conversations.find({"participants": me, "type": {"$ne": "direct"}}, {"participants": 1}))
    gone = direct + [g["_id"] for g in groups if set(g["participants"]) == {me}]

    uploads = {"$or": [{"user_id": me}, {"conversation_id": {"$in": gone}}]}
    remove_files(CHAT_BUCKET, [p for u in db["chat_uploads"].find(uploads) for p in attachment_paths([u["attachment"]])])
    db["chat_uploads"].delete_many(uploads)

    _delete_messages(db, {"$or": [{"sender_id": me}, {"conversation_id": {"$in": gone}}]})
    conversations.delete_many({"_id": {"$in": gone}})
    staying = [g["_id"] for g in groups if g["_id"] not in gone]
    refresh_last_message(db, staying)
    conversations.update_many({"created_by": me}, {"$unset": {"created_by": ""}})
    conversations.update_many({"_id": {"$in": staying}}, {"$pull": {"participants": me}, "$unset": {f"reads.{me}": ""}})


def erase_user_data(db, user_id: str) -> None:
    """Everything except the user document and the Supabase sign-in."""
    me = ObjectId(user_id)
    _leave_channels(db, user_id)
    delete_posts(db, {"user_id": me})
    delete_comments(db, {"user_id": me})

    reactions = PostReactions(db)
    for reaction in list(db["post_reactions"].find({"user_id": me}, {"post_id": 1})):
        reactions.remove(reaction["post_id"], me)
    liked = [like["comment_id"] for like in db["comment_likes"].find({"user_id": me}, {"comment_id": 1})]
    db["comment_likes"].delete_many({"user_id": me})
    for comment_id in liked:
        count = db["comment_likes"].count_documents({"comment_id": comment_id})
        db["threads"].update_one({"_id": comment_id}, {"$set": {"likes": count}})
    db["threads"].update_many(
        {"metadata.mentioned_users": {"$in": [me, user_id]}},
        {"$pull": {"metadata.mentioned_users": {"$in": [me, user_id]}}},
    )

    db["saved_posts"].delete_many({"user_id": me})
    db["blocks"].delete_many({"$or": [{"blocker": me}, {"blocked": me}]})
    db["reports"].delete_many({"$or": [{"reporter_id": me}, {"author_id": me}]})
    db["ai_conversations"].delete_many({"user_id": me})
    db["ai_chats"].delete_many({"_id": me})  # from before there were several chats
    db["ai_credits"].delete_many({"_id": me})
    db["friend_requests"].delete_many({"$or": [{"sender_id": me}, {"receiver_id": me}]})
    _leave_chats(db, me)
