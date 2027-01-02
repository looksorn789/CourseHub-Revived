"""Reports reach us, and blocked people can't see or reach each other."""
import contextlib
import json
from datetime import datetime
from types import SimpleNamespace

import mongomock
import pytest
from bson import ObjectId

from ai import tools
from conftest import bearer, make_token
from models.comment import Comment
from models.post import Post
from routes import safety
from utils.account_deletion import erase_user_data
from utils.blocks import block, blocked_ids

NOW = datetime(2027, 1, 1)


@pytest.fixture
def call(client):
    def send(method, path, user="bob", **body):
        headers = bearer(make_token(user)) if user else {}
        return client.open(f"/api{path}", method=method, json=body or None, headers=headers)
    return send


@pytest.fixture
def world(db, users, monkeypatch):
    """Ann wrote a post and a comment in a public channel, and has a chat with Bob."""
    ann, bob = ObjectId(users["ann"]), ObjectId(users["bob"])
    for name, user in (("Ann", ann), ("Bob", bob)):
        db.users.update_one({"_id": user}, {"$set": {"profile_completed": True, "profile": {"first_name": name}}})
    forum = db.forums.insert_one({
        "name": "Math", "slug": "math", "status": "active", "visibility": "public", "creator_id": users["ann"],
        "members": [{"user_id": users["ann"]}, {"user_id": users["bob"]}]}).inserted_id

    def post(author, title):
        return db.posts.insert_one({
            "forum_id": forum, "user_id": author, "title": title, "content": "text", "tags": ["algebra"],
            "tags_lower": ["algebra"], "created_at": NOW, "last_activity_at": NOW}).inserted_id

    made = SimpleNamespace(ann=ann, bob=bob, forum=forum, post=post(ann, "Ann's post"), bobs=post(bob, "Bob's post"))
    made.comment = db.threads.insert_one({
        "post_id": made.bobs, "user_id": ann, "parent_id": None, "status": "active", "content": "Ann's comment",
        "likes": 0, "created_at": NOW, "metadata": {"thread_depth": 0}}).inserted_id
    made.chat = db.conversations.insert_one({"type": "direct", "direct_key": "d", "participants": [ann, bob]}).inserted_id
    made.group = db.conversations.insert_one({"type": "group", "direct_key": "g", "participants": [ann, bob]}).inserted_id

    # mongomock can't run the real query's lookups, so only apply its filter.
    def list_posts(self, query, **_options):
        found = list(self.collection.find(query))
        return found, len(found)
    monkeypatch.setattr(Post, "list_posts_with_authors", list_posts)

    # Nor the feed's "is_member" expression; both are members here.
    find = mongomock.Collection.find

    def find_forums(self, *args, **kwargs):
        if len(args) > 1 and "is_member" in args[1]:
            return [{**forum, "is_member": True} for forum in find(self, args[0])]
        return find(self, *args, **kwargs)
    monkeypatch.setattr(mongomock.Collection, "find", find_forums)
    return made


@pytest.fixture
def emails(app, monkeypatch):
    sent = []
    monkeypatch.setitem(app.config, "REPORT_EMAIL", "owner@x.co")
    monkeypatch.setattr(safety, "send_email", lambda *args, **kwargs: sent.append((args, kwargs)))
    safety.hourly_reports._attempts.clear()
    return sent


# --- reports ---

def test_a_report_is_emailed_once(call, db, world, emails):
    body = {"post_id": str(world.post), "reason": "spam", "details": " Sells answers "}
    assert call("POST", "/safety/reports", **body).status_code == 201
    assert call("POST", "/safety/reports", **body).status_code == 200
    (recipient, subject, text), options = emails[0]
    assert len(emails) == 1 and recipient == "owner@x.co" and options == {"reply_to": "bob@x.co"}
    assert "Spam" in subject and f"/channel/math?post={world.post}" in text
    assert all(part in text for part in ("bob", "ann", "Ann's post", "Sells answers"))
    assert db.reports.find_one()["details"] == "Sells answers"


@pytest.mark.parametrize("change, status", [
    ({"reason": "boring"}, 400), ({"reason": ["spam"]}, 400), ({"details": "x" * 501}, 400), ({"details": 5}, 400),
    ({"post_id": "nope"}, 404), ({"post_id": str(ObjectId())}, 404), ({"post_id": None}, 404)])
def test_bad_reports(call, world, emails, change, status):
    assert call("POST", "/safety/reports", **{"post_id": str(world.post), "reason": "spam", **change}).status_code == status
    assert not emails


def test_who_can_report(call, db, world, emails):
    body = {"post_id": str(world.post), "reason": "spam"}
    assert call("POST", "/safety/reports", None, **body).status_code == 401
    assert call("POST", "/safety/reports", "ann", **body).status_code == 400  # her own
    db.forums.update_one({}, {"$set": {"visibility": "private"}, "$pull": {"members": {"user_id": str(world.bob)}}})
    assert call("POST", "/safety/reports", **body).status_code == 404
    assert not emails


def test_a_report_that_was_not_sent_says_so(app, call, db, world, emails, monkeypatch):
    body = {"post_id": str(world.post), "reason": "spam"}
    with monkeypatch.context() as broken:
        broken.setattr(safety, "send_email", lambda *_args, **_kwargs: 1 / 0)
        assert call("POST", "/safety/reports", **body).status_code == 502
    monkeypatch.setitem(app.config, "REPORT_EMAIL", None)
    assert call("POST", "/safety/reports", **body).status_code == 503
    assert db.reports.count_documents({}) == 0
    monkeypatch.setitem(app.config, "REPORT_EMAIL", "owner@x.co")
    assert call("POST", "/safety/reports", **body).status_code == 201


def test_reports_are_limited(call, db, world, emails):
    for _ in range(10):
        assert call("POST", "/safety/reports", post_id=str(world.post), reason="spam").status_code == 201
        db.reports.delete_many({})
    assert call("POST", "/safety/reports", post_id=str(world.post), reason="spam").status_code == 429
    assert len(emails) == 10


# --- blocking ---

@pytest.fixture(params=["bob blocked ann", "ann blocked bob"])
def blocked(request, db, world):
    """Bob is the one looking; it must not matter who pressed Block."""
    pair = (world.bob, world.ann) if request.param.startswith("bob") else (world.ann, world.bob)
    block(db, *pair)
    return world


PLACES = ["/posts/feed", "/posts/tag/algebra", "/posts/saved", "/posts/user/{ann}", "/posts/forum/{forum}",
          "/search?q=ann", "/search/suggestions", "/profile/users/search?q=ann", "/posts/{post}",
          "/profile/user/{ann}", "/profile/user/username/ann"]


@pytest.mark.parametrize("path", PLACES)
def test_visible_without_a_block(call, db, world, path):
    """Otherwise the next test would pass on an empty page."""
    db.saved_posts.insert_one({"post_id": world.post, "user_id": world.bob, "created_at": NOW})
    assert "Ann" in json.dumps(call("GET", path.format(**vars(world))).json)


@pytest.mark.parametrize("path", PLACES)
def test_hidden_everywhere_after_a_block(call, db, blocked, path):
    db.saved_posts.insert_one({"post_id": blocked.post, "user_id": blocked.bob, "created_at": NOW})
    response = call("GET", path.format(**vars(blocked)))
    assert response.status_code in (200, 404)
    assert "Ann" not in json.dumps(response.json)


def test_cannot_reach_each_other(call, db, blocked):
    ann, post, comment = str(blocked.ann), blocked.post, blocked.comment
    assert call("POST", "/friend-request/send", receiver_id=ann).status_code == 400
    assert call("GET", f"/friend-request/status/{ann}").status_code == 404
    assert call("POST", "/messages/conversations", participant_ids=[ann]).status_code == 403
    for path in ("messages", "attachments"):
        assert call("POST", f"/messages/conversations/{blocked.chat}/{path}", content="hi").status_code == 403
    assert call("PUT", f"/posts/{post}/reaction", type="heart").status_code == 404
    assert call("POST", f"/comments/post/{post}/comments", content="hi").status_code == 404
    assert call("POST", f"/comments/{comment}/replies", content="hi").status_code == 404
    assert call("POST", f"/comments/{comment}/like").status_code == 404
    assert call("POST", f"/messages/conversations/{blocked.group}/messages", shared_post_id=str(post)).status_code == 400
    assert db.messages.count_documents({}) == db.friend_requests.count_documents({}) == 0
    # Old messages stay readable, and groups carry on.
    assert call("GET", f"/messages/conversations/{blocked.chat}/messages").status_code == 200
    assert call("POST", f"/messages/conversations/{blocked.group}/messages", content="hi").status_code == 201


def test_comments_by_blocked_people_are_left_out(call, blocked, monkeypatch):
    asked = {}
    monkeypatch.setattr(Comment, "get_comments_with_threads", lambda *_args, **kwargs: asked.update(kwargs) or ([], 0))
    assert call("GET", f"/comments/post/{blocked.bobs}/comments").status_code == 200
    assert asked["hidden_users"] == {blocked.ann}


def test_courseai_does_not_see_them_either(app, db, blocked):
    with app.app_context():
        buttons = []
        results = [tools.run_tool(db, str(blocked.bob), name, args, buttons) for name, args in (
            ("search_coursehub", {"query": "ann"}), ("read_channel", {"channel": "math"}),
            ("read_post", {"post_id": str(blocked.post)}), ("read_post", {"post_id": str(blocked.bobs)}),
            ("suggest_page", {"page": "profile", "target": "ann"}),
            ("suggest_page", {"page": "post", "target": str(blocked.post)}))]
    assert "Bob's post" in json.dumps(results)
    assert "Ann" not in json.dumps(results) and not buttons


def test_blocking_and_unblocking(call, db, world):
    path = f"/safety/blocks/{world.ann}"
    db.friend_requests.insert_one({"sender_id": world.ann, "receiver_id": world.bob, "status": "accepted"})
    assert call("PUT", path).status_code == call("PUT", path).status_code == 200
    assert db.blocks.count_documents({}) == 1 and db.friend_requests.count_documents({}) == 0
    assert [p["username"] for p in call("GET", "/safety/blocks").json["people"]] == ["ann"]
    # Ann can't tell, and can't undo it.
    assert call("GET", "/safety/blocks", "ann").json["people"] == []
    call("DELETE", f"/safety/blocks/{world.bob}", "ann")
    assert blocked_ids(db, world.ann) == {world.bob}
    assert call("DELETE", path).status_code == 200
    assert blocked_ids(db, world.ann) == set()
    assert call("GET", f"/profile/user/{world.ann}").status_code == 200


def test_who_can_be_blocked(call, db, world):
    assert call("PUT", f"/safety/blocks/{world.ann}", None).status_code == 401
    assert call("PUT", f"/safety/blocks/{world.bob}").status_code == 400
    for nobody in ("nope", ObjectId()):
        assert call("PUT", f"/safety/blocks/{nobody}").status_code == 404
    assert db.blocks.count_documents({}) == 0


@pytest.mark.parametrize("who", ["ann", "bob"])
def test_deleting_an_account_keeps_blocks_but_not_their_reports(app, call, db, world, emails, deleted_files, who):
    call("POST", "/safety/reports", post_id=str(world.post), reason="spam")
    block(db, world.bob, world.ann)
    assert db.reports.count_documents({}) == 1
    with app.app_context():
        erase_user_data(db, str(getattr(world, who)))
    # Bob reported Ann's post. Her words are still there, so that report is too.
    assert (db.blocks.count_documents({}), db.reports.count_documents({})) == (1, 1 if who == "ann" else 0)


# --- liking a comment ---

def test_liking_a_comment_returns_the_new_count(call, db, world, monkeypatch):
    session = SimpleNamespace(start_transaction=contextlib.nullcontext)
    monkeypatch.setattr(db.client, "start_session", lambda: contextlib.nullcontext(session))
    mongomock.ignore_feature("session")
    try:
        answers = [call("POST", f"/comments/{world.comment}/like").json["data"] for _ in range(2)]
    finally:
        mongomock.warn_on_feature("session")
    assert answers == [{"liked": True, "likes": 1}, {"liked": False, "likes": 0}]
