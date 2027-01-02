"""Who may see what on a profile. Anything that returns another person's
profile must go through visible_profile or BASIC_FIELDS.

Name, username and avatar are always visible: posts and chats need them.
GPA and email are never shown to anyone else.
"""
from bson import ObjectId

from models.friend_request import RequestStatus
from utils.text import search_pattern

AUDIENCES = ("everyone", "friends", "only_me")
BASIC_FIELDS = ("first_name", "last_name", "avatar_config")
# setting -> the profile fields it covers
SECTIONS = {
    "bio": ("bio",),
    "education": ("school", "major", "graduation_date"),
    "activities": ("interests", "awards", "clubs", "certifications"),
    "friend_count": (),  # not a profile field; see friend_request.py
}


def privacy_settings(user) -> dict:
    """A user's settings, with defaults for anything they never changed."""
    saved = (user or {}).get("privacy") or {}
    return {
        **{section: saved.get(section, "everyone") for section in SECTIONS},
        "searchable": saved.get("searchable", True),
    }


def clean_settings(data):
    """(settings to save, None) or (None, error). Partial updates are fine."""
    if not isinstance(data, dict) or not data:
        return None, "No settings provided"
    for key, value in data.items():
        if key == "searchable":
            if not isinstance(value, bool):
                return None, "searchable must be true or false"
        elif key not in SECTIONS:
            return None, f"Unknown setting: {key}"
        elif value not in AUDIENCES:
            return None, f"{key} must be one of: {', '.join(AUDIENCES)}"
    return data, None


def friend_ids(db, user_id) -> set:
    me = ObjectId(user_id)
    return {
        r["receiver_id"] if r["sender_id"] == me else r["sender_id"]
        for r in db["friend_requests"].find(
            {"$or": [{"sender_id": me}, {"receiver_id": me}], "status": RequestStatus.ACCEPTED.value},
            {"sender_id": 1, "receiver_id": 1},
        )
    }


def can_see(user, section, viewer_id, friends) -> bool:
    audience = privacy_settings(user)[section]
    return (
        str(user["_id"]) == str(viewer_id)
        or audience == "everyone"
        or (audience == "friends" and user["_id"] in friends)
    )


def visible_profile(user, viewer_id, friends) -> dict:
    """The parts of someone's profile this viewer may see."""
    profile = user.get("profile") or {}
    fields = list(BASIC_FIELDS)
    for section, section_fields in SECTIONS.items():
        if can_see(user, section, viewer_id, friends):
            fields.extend(section_fields)
    return {f: profile[f] for f in fields if f in profile}


def person(user, viewer_id, friends) -> dict:
    """Someone as shown in lists and search results."""
    return {
        "_id": user["_id"],
        "username": user.get("username"),
        "created_at": user.get("created_at"),
        "profile": visible_profile(user, viewer_id, friends),
    }


def findable_query(viewer_id, friends, blocked) -> dict:
    """People who show up in search. Friends can always find each other;
    `blocked` (see utils/blocks.py) never show up."""
    return {
        "profile_completed": True,
        "_id": {"$nin": list(blocked)},
        "$or": [
            {"privacy.searchable": {"$ne": False}},
            {"_id": {"$in": [ObjectId(viewer_id), *friends]}},
        ],
    }


def people_search_query(text, viewer_id, friends, blocked) -> dict:
    """Every word must match the name or username, or the school or major where
    the viewer may see them: otherwise searching a school would reveal who
    goes there."""
    education_visible = {"$or": [
        {"privacy.education": {"$in": [None, "everyone"]}},
        {"privacy.education": "friends", "_id": {"$in": list(friends)}},
        {"_id": ObjectId(viewer_id)},
    ]}

    def matches(word):
        pattern = {"$regex": search_pattern(word), "$options": "i"}
        return {"$or": [
            {"username": pattern},
            {"profile.first_name": pattern},
            {"profile.last_name": pattern},
            {"$and": [
                education_visible,
                {"$or": [{"profile.school": pattern}, {"profile.major": pattern}]},
            ]},
        ]}

    return {"$and": [findable_query(viewer_id, friends, blocked), *map(matches, text.split()[:8] or [text])]}
