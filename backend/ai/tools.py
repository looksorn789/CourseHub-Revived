"""What CourseAi can look up. Read ai/RULES.md before changing anything here.

Every tool only reads, and only what the signed-in user may see. user_id comes
from their session; `args` come from the model and can't be trusted.
"""
import json
import re
from pathlib import Path
from urllib.parse import quote

from bson import ObjectId
from flask import current_app

from routes.search import visible_forums_query
from utils.blocks import blocked_ids, hide_blocked
from utils.privacy import friend_ids, people_search_query, person

MAX_RESULT = 12_000  # characters of one result sent to the model
MAX_BUTTONS = 3
FAILED = {"error": "That lookup didn't work."}
NOT_FOUND = {"error": "Not found, or the user can't see it."}

# page -> (button label, path)
_PLAIN_PAGES = {
    "home": ("Open Home", "/home"),
    "explore": ("Open Explore", "/explore"),
    "friends": ("Open Friends", "/friends"),
    "messages": ("Open Messages", "/messages"),
    "saved": ("Open Saved Posts", "/saved"),
    "settings": ("Open Settings", "/settings"),
    "help": ("Open the Help Center", "/help"),
}
PAGES = [*_PLAIN_PAGES, "channel", "profile", "post", "tag"]
# The steps the cursor follows. The same file as frontend/src/data/guides.json.
GUIDE_STEPS = json.loads((Path(__file__).parent / "guides.json").read_text(encoding="utf8"))["guides"]
GUIDES = list(GUIDE_STEPS)
BUTTON_TOOLS = {"suggest_page", "show_guide"}  # these only add a button to the answer


def _tool(name, description, **properties):
    return {
        "name": name,
        "description": description,
        "strict": True,
        "input_schema": {
            "type": "object",
            "properties": properties,
            "required": list(properties),
            "additionalProperties": False,
        },
    }


DEFINITIONS = [
    _tool(
        "search_coursehub",
        "Search people, channels and posts on CourseHub. Use one or two keywords, not a sentence.",
        query={"type": "string", "description": "Keywords, e.g. calculus"},
    ),
    _tool("list_my_channels", "List the channels the user has joined."),
    _tool(
        "read_channel",
        "Get a channel's description, rules and newest posts.",
        channel={"type": "string", "description": "The channel's slug, from another tool"},
    ),
    _tool(
        "read_post",
        "Get a post's full text and its comments.",
        post_id={"type": "string", "description": "The post's id, from another tool"},
    ),
    _tool(
        "suggest_page",
        "Show the user a button that opens a CourseHub page. Use it whenever a page would help them.",
        page={"type": "string", "enum": PAGES},
        target={
            "type": "string",
            "description": "channel: its slug. profile: the username. post: its id. tag: the tag. Otherwise empty.",
        },
    ),
    _tool(
        "show_guide",
        "Offer a Show me button. If the user presses it, a cursor slowly demonstrates the steps on the real pages "
        "without saving anything. Use it whenever the user asks how to do one of these things.",
        guide={"type": "string", "enum": GUIDES},
    ),
]
_SCHEMAS = {tool["name"]: tool["input_schema"]["properties"] for tool in DEFINITIONS}


def _valid(name, args) -> bool:
    """Exactly the arguments the tool declares, all short strings."""
    fields = _SCHEMAS[name]
    return (
        isinstance(args, dict)
        and set(args) == set(fields)
        and all(isinstance(value, str) and len(value) <= 200 for value in args.values())
        and all(args[f] in spec["enum"] for f, spec in fields.items() if "enum" in spec)
    )


def _channels(db, user_id, extra=None) -> dict:
    """{id: channel} the user may see. Posts are only ever read from these."""
    query = {"$and": [visible_forums_query(user_id), extra or {}]}
    fields = {"name": 1, "slug": 1, "description": 1, "rules": 1, "category": 1, "member_count": 1}
    return {c["_id"]: c for c in db["forums"].find(query, fields)}


def _channel_summary(channel) -> dict:
    return {
        "name": channel.get("name"),
        "slug": channel.get("slug"),
        "category": channel.get("category"),
        "description": (channel.get("description") or "")[:200],
        "members": channel.get("member_count"),
    }


def _authors(db, user_ids) -> dict:
    """{id: "First Last (@username)"}, which everyone may see."""
    fields = {"username": 1, "profile.first_name": 1, "profile.last_name": 1}
    names = {}
    for user in db["users"].find({"_id": {"$in": list(user_ids)}}, fields):
        profile = user.get("profile") or {}
        name = f"{profile.get('first_name') or ''} {profile.get('last_name') or ''}".strip()
        names[user["_id"]] = f"{name} (@{user.get('username')})".strip()
    return names


def _posts(db, user_id, channels, query, limit) -> list:
    """Newest matching posts within `channels`, shortened. None by anyone blocked."""
    allowed = {"forum_id": {"$in": list(channels)}, "user_id": hide_blocked(db, user_id)}
    found = list(
        db["posts"].find({"$and": [allowed, query]}).sort("_id", -1).limit(limit)
    )
    authors = _authors(db, {p["user_id"] for p in found})
    return [{
        "post_id": str(p["_id"]),
        "title": (p.get("title") or "")[:150],
        "text": (p.get("content") or "")[:300],
        "tags": p.get("tags") or [],
        "author": authors.get(p["user_id"]),
        "channel": channels[p["forum_id"]].get("slug"),
        "date": p["created_at"].date().isoformat() if p.get("created_at") else None,
    } for p in found]


def _search_coursehub(db, user_id, query):
    query = query.strip()
    if len(query) < 2:
        return {"error": "Search for at least 2 characters."}
    pattern = {"$regex": re.escape(query), "$options": "i"}
    friends = friend_ids(db, user_id)
    people = []
    for user in db["users"].find(people_search_query(query, user_id, friends, blocked_ids(db, user_id))).limit(5):
        shown = person(user, user_id, friends)
        shown["profile"].pop("avatar_config", None)
        shown["profile"]["bio"] = (shown["profile"].get("bio") or "")[:200]
        people.append({"username": shown["username"], **shown["profile"]})

    matches = {"$or": [{field: pattern} for field in ("name", "description", "category", "tags")]}
    channels = list(_channels(db, user_id, matches).values())[:5]
    posts = {"$or": [{field: pattern} for field in ("title", "content", "tags")]}
    return {
        "people": people,
        "channels": [_channel_summary(c) for c in channels],
        "posts": _posts(db, user_id, _channels(db, user_id), posts, 5),
    }


def _list_my_channels(db, user_id):
    mine = _channels(db, user_id, {"members.user_id": user_id})
    return {"channels": [_channel_summary(c) for c in list(mine.values())[:30]]}


def _read_channel(db, user_id, channel):
    found = _channels(db, user_id, {"slug": channel})
    if not found:
        return NOT_FOUND
    info = next(iter(found.values()))
    return {
        **_channel_summary(info),
        "rules": (info.get("rules") or "")[:1000],
        "newest_posts": _posts(db, user_id, found, {}, 10),
    }


def _find_post(db, user_id, post_id):
    if not ObjectId.is_valid(post_id):
        return None
    return next(iter(_posts(db, user_id, _channels(db, user_id), {"_id": ObjectId(post_id)}, 1)), None)


def _read_post(db, user_id, post_id):
    post = _find_post(db, user_id, post_id)
    if not post:
        return NOT_FOUND
    full = db["posts"].find_one({"_id": ObjectId(post_id)}, {"content": 1}) or {}
    comments = list(
        db["threads"].find(
            {"post_id": ObjectId(post_id), "status": "active", "user_id": hide_blocked(db, user_id)},
            {"user_id": 1, "content": 1},
        ).sort("_id", 1).limit(20)
    )
    authors = _authors(db, {c["user_id"] for c in comments})
    return {
        **post,
        "text": (full.get("content") or "")[:6000],
        "comments": [
            {"author": authors.get(c["user_id"]), "text": (c.get("content") or "")[:300]} for c in comments
        ],
    }


def _page(db, user_id, page, target):
    """(label, path), or None if there's no such page for this user."""
    found = _PLAIN_PAGES.get(page)
    if page == "channel":
        channel = next(iter(_channels(db, user_id, {"slug": target}).values()), None)
        found = channel and (f"Open {channel['name']}", f"/channel/{channel['slug']}")
    elif page == "profile":
        user = db["users"].find_one(
            {"username": target, "profile_completed": True, "_id": hide_blocked(db, user_id)}, {"username": 1}
        )
        found = user and (f"Open @{user['username']}", f"/profile/{user['username']}")
    elif page == "post":
        post = _find_post(db, user_id, target)
        found = post and (f"Open “{post['title'][:40]}”", f"/channel/{post['channel']}?post={post['post_id']}")
    elif page == "tag" and re.fullmatch(r"[\w .+#-]{1,50}", target):
        found = (f"See posts tagged {target}", f"/tags/{quote(target, safe='')}")
    return found


def _suggest_page(db, user_id, page, target, buttons):
    found = _page(db, user_id, page, target)
    if not found:
        return NOT_FOUND
    return _add_button(buttons, {"label": found[0], "path": found[1]})


def _show_guide(buttons, guide):
    return _add_button(buttons, {"label": "Show me", "guide": guide})


def _add_button(buttons, button):
    if button not in buttons:
        if len(buttons) >= MAX_BUTTONS:
            return {"error": "There are enough buttons already."}
        buttons.append(button)
    return {"button_shown": button["label"]}


_RUN = {
    "search_coursehub": _search_coursehub,
    "list_my_channels": _list_my_channels,
    "read_channel": _read_channel,
    "read_post": _read_post,
}


def run_tool(db, user_id, name, args, buttons) -> dict:
    """Run one of the tools above for this user. Never raises."""
    if name not in _SCHEMAS:
        return {"error": "There is no such tool."}
    if not _valid(name, args):
        return {"error": "Those arguments aren't valid."}
    try:
        if name == "suggest_page":
            return _suggest_page(db, user_id, buttons=buttons, **args)
        if name == "show_guide":
            return _show_guide(buttons, **args)
        return _RUN[name](db, user_id, **args)
    except Exception as e:  # pylint: disable=broad-exception-caught
        # Only the type: the message could quote what the user asked.
        current_app.logger.error(f"CourseAi tool {name} failed: {type(e).__name__}")
        return FAILED
