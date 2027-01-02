"""Deletes content together with everything that belongs to it.

MongoDB has no foreign keys, so nothing is removed on its own. Every route
that deletes or edits posts, comments or channels goes through here.

Files go before the documents that point to them, and every step can be
repeated: if something fails halfway, deleting again finishes the job.

Anything new that stores a post, comment or channel id must be added here.
"""
from models.forum import ForumStatus, ForumVisibility
from utils.storage import (
    CHANNEL_IMAGE_BUCKET,
    POST_IMAGE_BUCKET,
    storage_bucket,
    stored_image_path,
)


def remove_files(bucket: str, paths) -> None:
    """Unlike remove_images this raises, so a failed delete gets retried."""
    paths = [p for p in paths if p]
    for i in range(0, len(paths), 100):
        storage_bucket(bucket).remove(paths[i:i + 100])


def refresh_last_message(db, conversation_ids) -> None:
    """Rebuild the chat list preview after messages were removed."""
    for cid in conversation_ids:
        last = db["messages"].find_one({"conversation_id": cid, "deleted": {"$ne": True}}, sort=[("_id", -1)])
        db["conversations"].update_one({"_id": cid}, {"$set": {"last_message": last and {
            "_id": last["_id"],
            "content": last.get("content", "")[:200],
            "sender_id": last["sender_id"],
            "created_at": last["created_at"],
        }}})


def delete_comments(db, query) -> None:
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


def remove_shares(db, query) -> None:
    """Take shared posts out of chat messages. Sharing copies the title, text
    and author's name into the message, so they'd outlive the post."""
    messages = db["messages"]
    found = list(messages.find(query, {"conversation_id": 1}))
    if not found:
        return
    shared = {"_id": {"$in": [m["_id"] for m in found]}}
    # Older shares also repeat the title and link as text.
    messages.update_many({**shared, "content": {"$regex": '^Check out "'}}, {"$set": {"content": ""}})
    messages.update_many({**shared, "content": ""}, {"$set": {"deleted": True}, "$unset": {"shared_post": ""}})
    messages.update_many(shared, {"$unset": {"shared_post": ""}})
    refresh_last_message(db, {m["conversation_id"] for m in found})


def update_shares(db, post_id) -> None:
    """Copy an edited post's title, text and photo into the chats it's shared in."""
    post = db["posts"].find_one({"_id": post_id}, {"title": 1, "content": 1, "images": 1})
    shares = [m["_id"] for m in db["messages"].find({"shared_post.post_id": post_id}, {"_id": 1})]
    if not post or not shares:
        return
    snapshot = post_snapshot(post)
    db["messages"].update_many(
        {"_id": {"$in": shares}}, {"$set": {f"shared_post.{k}": v for k, v in snapshot.items()}}
    )
    db["conversations"].update_many(
        {"last_message._id": {"$in": shares}, "last_message.content": {"$regex": "^Shared a post: "}},
        {"$set": {"last_message.content": f"Shared a post: {snapshot['title']}"}},
    )


def post_snapshot(post) -> dict:
    """The parts of a post that are copied into a chat when it's shared."""
    return {
        "title": post.get("title", "")[:150],
        "excerpt": (post.get("content") or "")[:160],
        "image": (post.get("images") or [None])[0],
    }


def delete_posts(db, query) -> None:
    """Posts with their photos, comments, reactions, saves and chat shares."""
    posts = list(db["posts"].find(query, {"images": 1, "forum_id": 1}))
    ids = [p["_id"] for p in posts]
    if not ids:
        return
    remove_files(POST_IMAGE_BUCKET, [
        stored_image_path(POST_IMAGE_BUCKET, url) for p in posts for url in p.get("images") or []
    ])
    delete_comments(db, {"post_id": {"$in": ids}})
    db["post_reactions"].delete_many({"post_id": {"$in": ids}})
    db["saved_posts"].delete_many({"post_id": {"$in": ids}})
    db["reports"].delete_many({"post_id": {"$in": ids}})  # the email to us keeps a copy

    remove_shares(db, {"shared_post.post_id": {"$in": ids}})
    db["posts"].delete_many({"_id": {"$in": ids}})
    for forum_id in {p["forum_id"] for p in posts}:
        db["forums"].update_one(
            {"_id": forum_id}, {"$set": {"post_count": db["posts"].count_documents({"forum_id": forum_id})}}
        )


def delete_channel(db, forum) -> None:
    """A channel with its posts (and everything on them), images and pins."""
    # Hide it first, so nobody can post while it's being emptied.
    db["forums"].update_one({"_id": forum["_id"]}, {"$set": {"status": ForumStatus.DELETED.value}})
    delete_posts(db, {"forum_id": forum["_id"]})
    remove_files(CHANNEL_IMAGE_BUCKET, [
        stored_image_path(CHANNEL_IMAGE_BUCKET, forum.get(field)) for field in ("avatar_url", "banner_url")
    ])
    db["users"].update_many({"pinned_forums": forum["_id"]}, {"$pull": {"pinned_forums": forum["_id"]}})
    db["forums"].delete_one({"_id": forum["_id"]})


def sync_channel_shares(db, forum_id) -> None:
    """After a channel was edited: update its name in chats and, if it's now
    private, remove its posts from chats where someone isn't a member."""
    forum = db["forums"].find_one({"_id": forum_id}, {"name": 1, "slug": 1, "visibility": 1, "members.user_id": 1})
    post_ids = [p["_id"] for p in db["posts"].find({"forum_id": forum_id}, {"_id": 1})]
    shared = {"shared_post.post_id": {"$in": post_ids}}
    if forum.get("visibility") == ForumVisibility.PRIVATE.value:
        members = {m.get("user_id") for m in forum.get("members", [])}
        chats = db["conversations"].find(
            {"_id": {"$in": db["messages"].distinct("conversation_id", shared)}}, {"participants": 1}
        )
        exposed = [c["_id"] for c in chats if not {str(p) for p in c["participants"]} <= members]
        remove_shares(db, {**shared, "conversation_id": {"$in": exposed}})
    db["messages"].update_many(
        shared, {"$set": {"shared_post.forum": {"name": forum.get("name"), "slug": forum.get("slug")}}}
    )
