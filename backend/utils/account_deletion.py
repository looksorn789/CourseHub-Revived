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
from utils.storage import (
    CHANNEL_IMAGE_BUCKET,
    POST_IMAGE_BUCKET,
    storage_bucket,
    stored_image_path,
)


def _remove_files(bucket: str, paths) -> None:
    """Unlike remove_images this raises, so a failed delete gets retried."""
    paths = [p for p in paths if p]
    for i in range(0, len(paths), 100):
        storage_bucket(bucket).remove(paths[i:i + 100])


def _ids(collection, query) -> list:
    return [d["_id"] for d in collection.find(query, {"_id": 1})]


def _refresh_last_message(db, conversation_ids) -> None:
    """Rebuild the chat list preview after messages were removed."""
    for cid in conversation_ids:
        last = db["messages"].find_one({"conversation_id": cid, "deleted": {"$ne": True}}, sort=[("_id", -1)])
        db["conversations"].update_one({"_id": cid}, {"$set": {"last_message": last and {
            "_id": last["_id"],
            "content": last.get("content", "")[:200],
            "sender_id": last["sender_id"],
            "created_at": last["created_at"],
        }}})


def _delete_messages(db, query) -> None:
    files = [
        path
        for m in db["messages"].find({**query, "attachments": {"$exists": True}}, {"attachments": 1})
        for path in attachment_paths(m["attachments"])
    ]
    _remove_files(CHAT_BUCKET, files)
    db["messages"].delete_many(query)


def _delete_comments(db, query) -> None:
    """Comments with their replies and likes; fixes the counts they were in."""
    threads, likes = db["threads"], db["comment_likes"]
    found = {c["_id"]: c for c in threads.find(query, {"post_id": 1, "parent_id": 1})}
    level = list(found)
    while level:  # replies, replies to replies, ...
        replies = threads.find({"parent_id": {"$in": level}}, {"post_id": 1, "parent_id": 1})
        level = []
        for reply in replies:
            if reply["_id"] not in found:
                found[reply["_id"]] = reply
                level.append(reply["_id"])
    ids = list(found)
    likes.delete_many({"comment_id": {"$in": ids}})
    threads.delete_many({"_id": {"$in": ids}})
    for post_id in {c["post_id"] for c in found.values()}:
        count = threads.count_documents({"post_id": post_id, "parent_id": None, "status": "active"})
        db["posts"].update_one({"_id": post_id}, {"$set": {"comment_count": count}})
    for parent_id in {c["parent_id"] for c in found.values() if c.get("parent_id")} - set(ids):
        count = threads.count_documents({"parent_id": parent_id, "status": "active"})
        threads.update_one({"_id": parent_id}, {"$set": {"reply_count": count}})


def _delete_posts(db, query) -> None:
    """Posts with their photos, comments, reactions, saves and chat shares."""
    posts = list(db["posts"].find(query, {"images": 1, "forum_id": 1}))
    ids = [p["_id"] for p in posts]
    if not ids:
        return
    _remove_files(POST_IMAGE_BUCKET, [stored_image_path(POST_IMAGE_BUCKET, u) for p in posts for u in p.get("images") or []])
    _delete_comments(db, {"post_id": {"$in": ids}})
    db["post_reactions"].delete_many({"post_id": {"$in": ids}})
    db["saved_posts"].delete_many({"post_id": {"$in": ids}})

    # Sharing copies the title, text and author's name into the message.
    shared = {"shared_post.post_id": {"$in": ids}}
    chats = {m["conversation_id"] for m in db["messages"].find(shared, {"conversation_id": 1})}
    # Older shares also repeat the title and link as text.
    db["messages"].update_many({**shared, "content": {"$regex": '^Check out "'}}, {"$set": {"content": ""}})
    db["messages"].update_many({**shared, "content": ""}, {"$set": {"deleted": True}, "$unset": {"shared_post": ""}})
    db["messages"].update_many(shared, {"$unset": {"shared_post": ""}})
    _refresh_last_message(db, chats)

    db["posts"].delete_many({"_id": {"$in": ids}})
    for forum_id in {p["forum_id"] for p in posts}:
        db["forums"].update_one(
            {"_id": forum_id}, {"$set": {"post_count": db["posts"].count_documents({"forum_id": forum_id})}}
        )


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
        _delete_posts(db, {"forum_id": forum["_id"]})
        _remove_files(CHANNEL_IMAGE_BUCKET, [
            stored_image_path(CHANNEL_IMAGE_BUCKET, forum.get(k)) for k in ("avatar_url", "banner_url")
        ])
        db["users"].update_many({"pinned_forums": forum["_id"]}, {"$pull": {"pinned_forums": forum["_id"]}})
        forums.delete_one({"_id": forum["_id"]})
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
    _remove_files(CHAT_BUCKET, [p for u in db["chat_uploads"].find(uploads) for p in attachment_paths([u["attachment"]])])
    db["chat_uploads"].delete_many(uploads)

    _delete_messages(db, {"$or": [{"sender_id": me}, {"conversation_id": {"$in": gone}}]})
    conversations.delete_many({"_id": {"$in": gone}})
    staying = [g["_id"] for g in groups if g["_id"] not in gone]
    _refresh_last_message(db, staying)
    conversations.update_many({"created_by": me}, {"$unset": {"created_by": ""}})
    conversations.update_many({"_id": {"$in": staying}}, {"$pull": {"participants": me}, "$unset": {f"reads.{me}": ""}})


def erase_user_data(db, user_id: str) -> None:
    """Everything except the user document and the Supabase sign-in."""
    me = ObjectId(user_id)
    _leave_channels(db, user_id)
    _delete_posts(db, {"user_id": me})
    _delete_comments(db, {"user_id": me})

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
    db["friend_requests"].delete_many({"$or": [{"sender_id": me}, {"receiver_id": me}]})
    _leave_chats(db, me)
