"""Deleting an account: what people wrote stays, who they were doesn't."""
import json
from datetime import datetime
from types import SimpleNamespace

import pytest
from bson import ObjectId

from conftest import bearer, make_token
from routes import auth
from test_cleanup import add_channel, leftovers

NOW = datetime(2027, 1, 1)
SECRETS = ("bob@x.co", "Bobby", "Stone", "secret-bio", "secret-school", "3.9")


@pytest.fixture
def call(client):
    def send(method, path, user="ann", **body):
        return client.open(f"/api{path}", method=method, json=body or None, headers=bearer(make_token(user)))
    return send


@pytest.fixture
def world(db, users, monkeypatch, deleted_files):
    """Ann's channel with Bob's post; Ann commented and Bob replied. They share a chat."""
    ann, bob = ObjectId(users["ann"]), ObjectId(users["bob"])
    db.users.update_one({"_id": ann}, {"$set": {"profile_completed": True, "profile": {"first_name": "Ann"}}})
    db.users.update_one({"_id": bob}, {"$set": {
        "profile_completed": True, "password": "hash", "privacy": {"bio": "everyone"},
        "profile": {"first_name": "Bobby", "last_name": "Stone", "bio": "secret-bio", "school": "secret-school", "gpa": "3.9"}}})
    made = add_channel(db, users, "math")
    db.messages.update_one({"_id": made.message}, {"$set": {"shared_post.author": {"username": "bob", "name": "Bobby Stone"}}})
    made.hello = db.messages.insert_one(
        {"conversation_id": made.chat, "sender_id": bob, "content": "hello", "created_at": NOW}).inserted_id
    made.group = db.conversations.insert_one({"type": "group", "participants": [ann, bob], "direct_key": "g"}).inserted_id
    db.friend_requests.insert_one({"sender_id": ann, "receiver_id": bob, "status": "accepted"})
    response = SimpleNamespace(ok=True, status_code=200, text="")
    monkeypatch.setattr(auth.requests, "delete", lambda *_args, **_kwargs: response)
    made.ann, made.bob, made.supabase = ann, bob, response
    return made


def delete_bob(call, **body):
    return call("DELETE", "/auth/delete_account", "bob", email="bob@x.co", **body)


def test_what_they_wrote_stays_without_their_details(call, db, world, deleted_files):
    before = leftovers(db, world)
    assert delete_bob(call).status_code == 200
    assert leftovers(db, world) == before and deleted_files == []
    everything = json.dumps([list(db[name].find()) for name in db.list_collection_names()], default=str)
    assert not [secret for secret in SECRETS if secret in everything]
    bob = db.users.find_one({"_id": world.bob})
    assert set(bob) == {"_id", "username", "deleted", "deleted_at", "profile_completed", "profile"}
    assert db.messages.find_one({"_id": world.message})["shared_post"]["author"] == {
        "username": bob["username"], "name": "Deleted user"}


def test_the_profile_stays_as_a_deleted_user(call, db, world):
    delete_bob(call)
    username = db.users.find_one({"_id": world.bob})["username"]
    profile = call("GET", f"/profile/user/username/{username}").json
    assert profile["deleted"] is True
    assert (profile["profile"]["first_name"], profile["profile"]["last_name"]) == ("Deleted", "user")
    assert call("GET", "/profile/user/username/bob").status_code == 404
    for word in ("bob", "deleted"):
        assert str(world.bob) not in json.dumps(call("GET", f"/profile/users/search?q={word}").json)


def test_nobody_can_add_or_message_them(call, db, world):
    delete_bob(call)
    answer = call("POST", "/friend-request/send", receiver_id=str(world.bob))
    assert (answer.status_code, answer.json["error"]) == (400, "This account no longer exists")
    for nobody in ("nope", str(ObjectId())):
        assert call("POST", "/friend-request/send", receiver_id=nobody).status_code == 400
    assert db.friend_requests.count_documents({}) == 0
    for path in ("messages", "attachments"):
        answer = call("POST", f"/messages/conversations/{world.chat}/{path}", content="hi")
        assert (answer.status_code, answer.json["error"]) == (403, "This account no longer exists")
    assert call("POST", "/messages/conversations", participant_ids=[str(world.bob)]).status_code == 400
    # The chat can still be read, and the group carries on without him.
    texts = [m["content"] for m in call("GET", f"/messages/conversations/{world.chat}/messages").json["data"]["messages"]]
    assert texts == ["", "hello"]
    assert db.conversations.find_one({"_id": world.group})["participants"] == [world.ann]
    assert call("POST", f"/messages/conversations/{world.group}/messages", content="hi").status_code == 201


def test_a_chat_goes_when_both_are_gone(call, db, world):
    delete_bob(call)
    assert call("DELETE", "/auth/delete_account", email="ann@x.co").status_code == 200
    assert db.conversations.count_documents({}) == db.messages.count_documents({}) == 0
    assert db.posts.count_documents({}) == 1


def test_choosing_to_delete_what_they_wrote(call, db, world, deleted_files):
    assert delete_bob(call, delete_content=True).status_code == 200
    assert leftovers(db, world) == {} and deleted_files == ["math-photo.png"]
    assert db.messages.count_documents({"sender_id": world.bob}) == 0
    assert db.conversations.count_documents({"_id": world.chat}) == 1  # Ann's side
    assert db.forums.find_one({"_id": world.forum})["creator_id"] == str(world.ann)


@pytest.mark.parametrize("value", ["true", 1, None, {"a": 1}])
def test_only_a_clear_yes_deletes_what_they_wrote(call, db, world, value):
    assert delete_bob(call, delete_content=value).status_code == 200
    assert db.posts.count_documents({}) == 1


def channel_of(db, owner, *members, **fields):
    return db.forums.insert_one({
        "name": "Art", "slug": "art", "status": "active", "visibility": "public", "creator_id": str(owner),
        "members": [{"user_id": str(m), "role": "member"} for m in (owner, *members)],
        "member_count": 1 + len(members), **fields}).inserted_id


def test_a_channel_gets_a_new_owner(call, db, world):
    art = channel_of(db, world.bob, world.ann)
    delete_bob(call)
    channel = db.forums.find_one({"_id": art})
    assert (channel["creator_id"], channel["member_count"]) == (str(world.ann), 1)
    assert [(m["user_id"], m["role"]) for m in channel["members"]] == [(str(world.ann), "admin")]


def test_an_empty_channel_goes_to_the_first_to_join(call, db, world):
    art = channel_of(db, world.bob)
    db.posts.insert_one({"forum_id": art, "user_id": world.bob, "title": "Plushie"})
    delete_bob(call)
    channel = db.forums.find_one({"_id": art})
    assert (channel["creator_id"], channel["members"], channel["member_count"]) == (None, [], 0)
    assert call("POST", f"/forums/{art}/members", action="join").status_code == 200
    cat = str(db.users.insert_one({"supabase_id": "cat", "username": "cat", "verified": True}).inserted_id)
    assert call("POST", f"/forums/{art}/members", "cat", action="join").status_code == 200
    channel = db.forums.find_one({"_id": art})
    assert (channel["creator_id"], channel["member_count"]) == (str(world.ann), 2)
    assert [(m["user_id"], m["role"]) for m in channel["members"]] == [(str(world.ann), "admin"), (cat, "member")]


def test_joining_a_normal_channel_does_not_take_it_over(call, db, world):
    art = channel_of(db, world.bob)
    assert call("POST", f"/forums/{art}/members", action="join").status_code == 200
    assert db.forums.find_one({"_id": art})["creator_id"] == str(world.bob)


@pytest.mark.parametrize("fields, body", [({"visibility": "private"}, {}), ({}, {"delete_content": True})])
def test_channels_nobody_could_use_are_deleted(call, db, world, fields, body):
    art = channel_of(db, world.bob, **fields)
    delete_bob(call, **body)
    assert db.forums.count_documents({"_id": art}) == 0


def test_a_failed_deletion_can_be_finished(call, db, world):
    world.supabase.ok, world.supabase.status_code = False, 500
    assert delete_bob(call).status_code == 502
    assert db.users.find_one({"_id": world.bob})["email"] == "bob@x.co"  # can still sign in
    world.supabase.ok = True
    assert delete_bob(call).status_code == 200
    assert db.users.find_one({"_id": world.bob})["deleted"] is True


def test_who_can_delete_an_account(client, call, db, world):
    assert client.delete("/api/auth/delete_account", json={"email": "bob@x.co"}).status_code == 401
    assert call("DELETE", "/auth/delete_account", "ann", email="bob@x.co").status_code == 400
    delete_bob(call)
    assert delete_bob(call).status_code == 404  # the old session is useless
    assert db.users.count_documents({"deleted": True}) == 1


def test_the_email_can_be_used_again_but_not_the_name(app, db, world, call):
    delete_bob(call)
    with app.app_context():
        from models.user import UserModel  # pylint: disable=import-outside-toplevel
        people = UserModel(db, None)
        assert people.find_by_email("bob@x.co") is None
        assert not people.username_taken("bob")
        assert people.username_taken("Deleted_abc")
