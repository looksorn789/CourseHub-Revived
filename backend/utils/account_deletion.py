"""What happens when someone deletes their account (Settings > Delete account).

What they wrote stays, so other people's conversations still make sense, but
nothing in it says who they were: the user document is replaced by an empty
"Deleted user" (see leave_deleted_user). They can choose to have their posts,
comments and messages deleted as well. Everything private always goes.

Every step can be repeated, and the user document is replaced last, by the
caller. So if something fails halfway, nothing is lost track of and running it
again finishes the job.

Anything new that stores a user id, or a copy of a name, must be added here.
"""
from datetime import datetime

from bson import ObjectId

from models.forum import ForumRole, ForumStatus, ForumVisibility
from models.post_reaction import PostReactions
from utils.chat_files import CHAT_BUCKET, attachment_paths
from utils.cleanup import delete_channel, delete_comments, delete_posts, refresh_last_message, remove_files


DELETED_NAME = {"first_name": "Deleted", "last_name": "user"}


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


def deleted_username(user_id) -> str:
    return f"deleted_{str(user_id)[-12:]}"


def leave_deleted_user(db, user_id: str) -> None:
    """Replaces the whole user document, so no detail can be forgotten. It
    can't sign in (no email or supabase_id) and isn't found in search."""
    db["users"].replace_one({"_id": ObjectId(user_id)}, {
        "username": deleted_username(user_id),
        "deleted": True,
        "deleted_at": datetime.utcnow(),
        "profile_completed": False,
        "profile": {**DELETED_NAME, "avatar_config": {"style": "initials", "seed": "Deleted User"}},
    })


def _leave_channels(db, user_id: str, delete_content: bool) -> None:
    """Channels with other members get a new owner. Without any, a public one
    stays for whoever joins first (see Forum.add_member). Nobody could ever
    get into a private one again, so that is deleted."""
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
        elif (
            forum.get("status") != ForumStatus.ACTIVE.value
            or forum.get("visibility") == ForumVisibility.PRIVATE.value
            or (delete_content and not db["posts"].find_one({"forum_id": forum["_id"]}, {"_id": 1}))
        ):
            delete_channel(db, forum)
        else:
            forums.update_one({"_id": forum["_id"]}, {"$set": {"creator_id": None}})
    forums.update_many(
        {"members.user_id": user_id},
        {"$pull": {"members": {"user_id": user_id}}, "$inc": {"member_count": -1}},
    )


def _leave_chats(db, me: ObjectId, delete_content: bool) -> None:
    """The others keep their chats and can read on. Groups carry on without
    the person; a one-to-one chat can't be replied to. Chats with nobody left
    in them are deleted."""
    conversations = db["conversations"]
    chats = list(conversations.find({"participants": me}, {"participants": 1, "type": 1}))
    people = {p for chat in chats for p in chat["participants"]} - {me}
    here = set(_ids(db["users"], {"_id": {"$in": list(people)}, "deleted": {"$ne": True}}))
    gone = [chat["_id"] for chat in chats if not here & set(chat["participants"])]
    staying = [chat["_id"] for chat in chats if chat["_id"] not in gone]

    uploads = {"$or": [{"user_id": me}, {"conversation_id": {"$in": gone}}]}
    remove_files(CHAT_BUCKET, [p for u in db["chat_uploads"].find(uploads) for p in attachment_paths([u["attachment"]])])
    db["chat_uploads"].delete_many(uploads)

    _delete_messages(db, {"conversation_id": {"$in": gone}})
    conversations.delete_many({"_id": {"$in": gone}})
    if delete_content:
        _delete_messages(db, {"sender_id": me})
        refresh_last_message(db, staying)
    conversations.update_many({"created_by": me}, {"$unset": {"created_by": ""}})
    conversations.update_many(
        {"_id": {"$in": staying}, "type": {"$ne": "direct"}},
        {"$pull": {"participants": me}, "$unset": {f"reads.{me}": ""}},
    )


def erase_user_data(db, user_id: str, delete_content: bool = False) -> None:
    """Everything except the user document and the Supabase sign-in.
    delete_content: also what they wrote."""
    me = ObjectId(user_id)
    if delete_content:
        delete_posts(db, {"user_id": me})
        delete_comments(db, {"user_id": me})
    _leave_channels(db, user_id, delete_content)
    # Posts shared in chats carry a copy of the author's name.
    db["messages"].update_many(
        {"shared_post.post_id": {"$in": _ids(db["posts"], {"user_id": me})}},
        {"$set": {"shared_post.author": {
            "username": deleted_username(user_id), "name": " ".join(DELETED_NAME.values()),
        }}},
    )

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
    # Blocks stay: what this person wrote must not turn up again for someone
    # who blocked them. So do reports about what they wrote.
    db["reports"].delete_many({"reporter_id": me})
    db["ai_conversations"].delete_many({"user_id": me})
    db["ai_chats"].delete_many({"_id": me})  # from before there were several chats
    db["ai_credits"].delete_many({"_id": me})
    db["friend_requests"].delete_many({"$or": [{"sender_id": me}, {"receiver_id": me}]})
    _leave_chats(db, me, delete_content)
