"""Private channels and hidden profile details stay hidden everywhere."""
import json

import pytest
from bson import ObjectId

from conftest import bearer, make_token
from models.comment import basic_profile
from models.post import Post

PROFILE = {
    "first_name": "Ann", "last_name": "Lee", "avatar_config": {"style": "x"}, "gpa": "3.9", "bio": "my bio",
    "school": "MIT", "major": "Physics", "graduation_date": "2028", "interests": ["chess"], "awards": [],
    "clubs": [], "certifications": [],
}


@pytest.fixture
def get(client):
    return lambda path, user="bob": client.get(f"/api{path}", headers=bearer(make_token(user)) if user else {})


@pytest.fixture
def ann(db, users):
    db.users.update_one({"username": "ann"}, {"$set": {"profile": dict(PROFILE), "profile_completed": True}})
    db.users.update_one({"username": "bob"}, {"$set": {"profile": {"first_name": "Bob"}, "profile_completed": True}})
    return users["ann"]


@pytest.fixture
def befriend(db, users):
    def add(status="accepted"):
        db.friend_requests.insert_one({
            "sender_id": ObjectId(users["ann"]), "receiver_id": ObjectId(users["bob"]),
            "status": status, "created_at": "now"})
    return add


def set_privacy(client, **settings):
    return client.patch("/api/profile/privacy", json=settings, headers=bearer(make_token("ann")))


def names(response):
    return [u["username"] for u in response.json["data"]]


def test_everything_but_gpa_and_email_is_visible_by_default(get, ann):
    for path in (f"/profile/user/{ann}", "/profile/user/username/ann"):
        body = get(path).json
        assert body["profile"] == {k: v for k, v in PROFILE.items() if k != "gpa"}
        assert "email" not in body


@pytest.mark.parametrize("audience, friend, visible", [
    ("everyone", False, True), ("friends", False, False), ("friends", True, True), ("only_me", True, False),
])
def test_audiences(client, get, ann, befriend, audience, friend, visible):
    befriend("accepted" if friend else "pending")
    assert set_privacy(client, bio=audience, education=audience, activities=audience,
                       friend_count=audience).status_code == 200
    hidden_keys = {"bio", "school", "major", "graduation_date", "interests", "awards", "clubs", "certifications"}
    profile = get(f"/profile/user/{ann}").json["profile"]
    assert hidden_keys & set(profile) == (hidden_keys if visible else set())
    assert profile["first_name"] == "Ann"
    status = get(f"/friend-request/status/{ann}").json
    assert (status["friend_count"] is not None) is visible
    # Lists of people follow the same settings.
    people = [f["profile"] for f in get("/friends").json["friends"]]
    people += [r["sender"]["profile"] for r in get("/friend-request/pending").json["requests"]]
    people += [u["profile"] for u in get("/profile/users/search?q=ann").json["data"]]
    people += [u["profile"] for u in get("/search/suggestions").json["data"]["people"]]
    assert len(people) == 3
    assert all(("school" in p) is visible and "gpa" not in p for p in people)
    # You always see all of your own.
    assert get(f"/profile/user/{ann}", "ann").json["profile"]["school"] == "MIT"
    assert get("/profile/user", "ann").json["profile"]["gpa"] == "3.9"


@pytest.fixture
def no_posts(monkeypatch):
    monkeypatch.setattr(Post, "list_posts_with_authors", lambda *_args, **_kwargs: ([], 0))


def test_searching_a_hidden_school_does_not_find_the_person(client, get, ann, befriend, no_posts):
    def found(user="bob"):
        people = get("/search?q=mit", user).json["data"]["people"]
        quick = names(get("/profile/users/search?q=mit", user))
        assert [p["username"] for p in people] == quick
        return quick

    assert found() == ["ann"]
    set_privacy(client, education="friends")
    assert found() == []
    assert found("ann") == ["ann"]
    befriend()
    assert found() == ["ann"]
    set_privacy(client, education="only_me")
    assert found() == []


def test_hiding_from_search(client, get, ann, befriend, no_posts):
    set_privacy(client, searchable=False)

    def found():
        return (names(get("/profile/users/search?q=ann")),
                [p["username"] for p in get("/search?q=ann").json["data"]["people"]],
                [p["username"] for p in get("/search/suggestions").json["data"]["people"]])

    assert found() == ([], [], [])
    befriend()
    assert found() == (["ann"], ["ann"], ["ann"])


def test_settings_are_checked_and_merged(client, get, ann):
    for bad in ({}, {"bio": "nobody"}, {"searchable": "no"}, {"gpa": "everyone"}, {"bio.x": "friends"}):
        assert set_privacy(client, **bad).status_code == 400
    set_privacy(client, bio="friends")
    response = set_privacy(client, searchable=False)
    expected = {"bio": "friends", "education": "everyone", "activities": "everyone",
                "friend_count": "everyone", "searchable": False}
    assert response.json["privacy"] == get("/profile/user", "ann").json["privacy"] == expected


def test_comments_only_carry_name_and_avatar():
    assert basic_profile({"profile": PROFILE}) == {k: PROFILE[k] for k in ("first_name", "last_name", "avatar_config")}


def test_email_and_username_edits(client, db, ann):
    def save(**body):
        return client.put("/api/profile/user", json=body, headers=bearer(make_token("ann")))

    assert save(email="new@x.co", username="ann").status_code == 400
    assert save(email="ann@x.co", username="bob").json["error"] == "That username is already taken"
    assert save(email="ann@x.co", username="annie", profile={"bio": "hi"}).status_code == 200
    saved = db.users.find_one({"supabase_id": "ann"})
    assert (saved["email"], saved["username"], saved["profile"]["bio"]) == ("ann@x.co", "annie", "hi")
    signup = client.post("/api/auth/signup", json={"email": "c@x.co", "username": "bob", "password": "p"})
    assert signup.status_code == 409


@pytest.mark.parametrize("user, visible", [("ann", True), ("bob", False), (None, False)])
def test_private_channels(get, db, users, no_posts, user, visible):
    db.forums.insert_many([
        {"name": "Secret club", "slug": "secret", "description": "club", "status": "active", "visibility": "private",
         "members": [{"user_id": users["ann"], "role": "admin"}], "creator_id": users["ann"]},
        {"name": "Open club", "slug": "open", "description": "club", "status": "active", "visibility": "public",
         "members": [], "creator_id": users["ann"]},
        {"name": "No member list", "slug": "broken", "description": "club", "status": "active", "visibility": "private"},
    ])
    secret = str(db.forums.find_one({"slug": "secret"})["_id"])
    assert get("/forums/secret", user).status_code == get(f"/forums/{secret}", user).status_code == (
        200 if visible else 404)
    assert get("/forums/open", user).status_code == 200
    paths = ["/forums/", "/forums/?search=club"]  # Explore
    if user:
        paths += ["/search?q=club", "/search/suggestions"]
    for path in paths:
        body = json.dumps(get(path, user).json)
        assert ("Secret club" in body) is visible, path
        assert "Open club" in body
        assert "No member list" not in body


def test_search_by_full_name(client, get, ann):
    assert names(get("/profile/users/search?q=ann lee")) == ["ann"]
    assert names(get("/profile/users/search?q=lee physics")) == ["ann"]
    assert names(get("/profile/users/search?q=ann smith")) == []
    set_privacy(client, education="friends")
    assert names(get("/profile/users/search?q=ann physics")) == []
