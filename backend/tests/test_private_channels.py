"""People outside a private channel can't read, join or write in it."""
import pytest
from bson import ObjectId

from conftest import bearer, make_token
from models.comment import Comment
from models.post import Post


@pytest.fixture
def channels(db, users):
    """A private channel Ann is in and a public one, each with a post and comment."""
    ids = {}
    for kind, members in (("private", [{"user_id": users["ann"], "role": "member"}]), ("public", [])):
        forum = db.forums.insert_one(
            {"name": kind, "slug": kind, "status": "active", "visibility": kind,
             "creator_id": "someone-else", "members": members}
        ).inserted_id
        post = db.posts.insert_one({"forum_id": forum, "title": f"{kind} post"}).inserted_id
        comment = db.threads.insert_one({
            "post_id": post, "user_id": ObjectId(users["ann"]), "status": "active", "parent_id": None}).inserted_id
        ids[kind] = {"forum": str(forum), "post": str(post), "comment": str(comment)}
    return ids


@pytest.fixture(autouse=True)
def writes(monkeypatch):
    """Record writes instead of saving: the fake database has no transactions."""
    saved = []

    def record(result):
        return lambda *_args: saved.append(1) or result

    monkeypatch.setattr(Post, "create_post", record((None, "stop here")))
    monkeypatch.setattr(Comment, "create_comment", record(({"_id": "new"}, None)))
    monkeypatch.setattr(Comment, "toggle_like", record((True, "Comment liked")))
    monkeypatch.setattr(Comment, "get_comments_with_threads", lambda *_args, **_kwargs: ([], 0))
    return saved


WRITES = [
    ("/api/posts/forum/{forum}", {"title": "t", "content": "c", "type": "discussion"}),
    ("/api/comments/post/{post}/comments", {"content": "hi"}),
    ("/api/comments/{comment}/replies", {"content": "hi"}),
    ("/api/comments/{comment}/like", {}),
]


@pytest.mark.parametrize("path, body", WRITES)
@pytest.mark.parametrize("user, kind, allowed", [
    ("bob", "private", False), ("ann", "private", True), ("bob", "public", True),
])
def test_writing(client, channels, writes, path, body, user, kind, allowed):
    response = client.post(path.format(**channels[kind]), json=body, headers=bearer(make_token(user)))
    assert (response.status_code == 404) is not allowed
    assert len(writes) == int(allowed)


@pytest.mark.parametrize("user, kind, status", [
    ("bob", "private", 404), ("ann", "private", 200), ("bob", "public", 200),
])
def test_reading_comments(client, channels, user, kind, status):
    path = f"/api/comments/post/{channels[kind]['post']}/comments"
    assert client.get(path, headers=bearer(make_token(user))).status_code == status


def test_unknown_or_malformed_ids(client, channels):
    for post_id in (ObjectId(), "not-an-id"):
        response = client.get(f"/api/comments/post/{post_id}/comments", headers=bearer(make_token()))
        assert response.status_code == 404


def test_all_posts_are_not_listed(client, channels):
    for path in ("/api/posts", "/api/posts/"):
        response = client.get(path)
        assert response.status_code in (404, 405)
        assert b"private post" not in response.data


def test_private_posts_hidden_when_signed_out(client, channels):
    assert client.get(f"/api/posts/forum/{channels['private']['forum']}").status_code == 404


def test_joining(client, db, channels, users):
    def join(kind):
        return client.post(
            f"/api/forums/{channels[kind]['forum']}/members",
            json={"action": "join"}, headers=bearer(make_token("bob")),
        ).status_code

    assert join("private") == 404
    private = db.forums.find_one({"visibility": "private"})
    assert [m["user_id"] for m in private["members"]] == [users["ann"]]
    assert join("public") == 200


def test_member_can_leave_private_channel(client, channels):
    response = client.post(
        f"/api/forums/{channels['private']['forum']}/members",
        json={"action": "leave"}, headers=bearer(make_token("ann")),
    )
    assert response.status_code == 200
