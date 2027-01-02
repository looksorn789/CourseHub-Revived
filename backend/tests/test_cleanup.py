"""Deleting or editing something leaves nothing behind or out of date."""
from datetime import datetime
from types import SimpleNamespace

import pytest
from bson import ObjectId

from conftest import bearer, make_token
from models.comment import Comment
from utils import cleanup

NOW = datetime(2027, 1, 1)


def image(bucket, name):
    return f"https://test.supabase.co/storage/v1/object/public/{bucket}/{name}"


def add_channel(db, users, name, **fields):
    """Ann's channel, with a post by Bob that has one of everything on it."""
    ann, bob = ObjectId(users["ann"]), ObjectId(users["bob"])
    forum = db.forums.insert_one({
        "name": name, "slug": name, "description": "About " + name, "category": "General", "tags": ["general"],
        "status": "active", "visibility": "public", "creator_id": users["ann"], "updated_at": NOW,
        "members": [{"user_id": users["ann"], "role": "admin"}, {"user_id": users["bob"], "role": "member"}],
        "avatar_url": image("channel-images", f"{name}-icon.png"), "post_count": 1, **fields,
    }).inserted_id
    post = db.posts.insert_one({
        "forum_id": forum, "user_id": bob, "title": f"{name} post", "content": "Some long content",
        "type": "discussion", "tags": ["old"], "images": [image("post-images", f"{name}-photo.png")],
        "comment_count": 1, "created_at": NOW, "updated_at": NOW, "last_activity_at": NOW, "metadata": {},
    }).inserted_id

    def comment(user, parent):
        new = db.threads.insert_one({
            "post_id": post, "user_id": user, "parent_id": parent, "status": "active", "content": "hi",
            "reply_count": 0, "metadata": {},
        }).inserted_id
        db.comment_likes.insert_one({"comment_id": new, "user_id": ann})
        return new

    top = comment(ann, None)
    reply = comment(bob, top)
    db.post_reactions.insert_one({"post_id": post, "user_id": ann, "type": "heart"})
    db.saved_posts.insert_one({"post_id": post, "user_id": ann})
    db.users.update_one({"_id": bob}, {"$push": {"pinned_forums": forum}})
    chat = db.conversations.insert_one({"participants": [ann, bob], "type": "direct", "direct_key": name}).inserted_id
    message = db.messages.insert_one({
        "conversation_id": chat, "sender_id": ann, "content": "", "created_at": NOW,
        "shared_post": {"post_id": post, "title": f"{name} post", "forum": {"name": name, "slug": name}},
    }).inserted_id
    db.conversations.update_one({"_id": chat}, {"$set": {
        "last_message": {"_id": message, "content": f"Shared a post: {name} post"}}})
    return SimpleNamespace(forum=forum, post=post, top=top, reply=reply, chat=chat, message=message)


@pytest.fixture
def channel(db, users):
    return add_channel(db, users, "math")


@pytest.fixture
def other(db, users):
    """A second channel that must come out of every test untouched."""
    made = add_channel(db, users, "art")
    before = leftovers(db, made)
    yield made
    assert leftovers(db, made) == before


def leftovers(db, made):
    """Collections that still hold something of this channel's post."""
    counts = {
        "posts": db.posts.count_documents({"_id": made.post}),
        "threads": db.threads.count_documents({"post_id": made.post}),
        "comment_likes": db.comment_likes.count_documents({"comment_id": {"$in": [made.top, made.reply]}}),
        "post_reactions": db.post_reactions.count_documents({"post_id": made.post}),
        "saved_posts": db.saved_posts.count_documents({"post_id": made.post}),
        "shares": db.messages.count_documents({"shared_post.post_id": made.post}),
    }
    return {name: count for name, count in counts.items() if count}


def call(client, method, path, user, **body):
    return client.open(f"/api{path}", method=method, json=body, headers=bearer(make_token(user)))


def test_deleting_a_post(client, db, channel, other, deleted_files):
    assert call(client, "DELETE", f"/posts/{channel.post}", "ann").status_code == 403
    assert call(client, "DELETE", f"/posts/{channel.post}", "bob").status_code == 200
    assert leftovers(db, channel) == {}
    assert deleted_files == ["math-photo.png"]
    assert db.forums.find_one({"_id": channel.forum})["post_count"] == 0
    # The chat message was only the post, so it goes too.
    assert db.messages.find_one({"_id": channel.message})["deleted"] is True
    assert db.conversations.find_one({"_id": channel.chat})["last_message"] is None


def test_deleting_a_channel(client, db, channel, other, deleted_files):
    path = f"/forums/{channel.forum}"
    assert call(client, "DELETE", path, "bob").status_code == 403
    assert call(client, "DELETE", path, "ann").status_code == 200
    assert leftovers(db, channel) == {}
    assert sorted(deleted_files) == ["math-icon.png", "math-photo.png"]
    assert db.forums.count_documents({"_id": channel.forum}) == 0
    assert db.users.count_documents({"pinned_forums": channel.forum}) == 0


def test_channel_admins_who_are_not_the_owner_cannot_delete_it(client, db, channel, users):
    db.forums.update_one({"_id": channel.forum, "members.user_id": users["bob"]},
                         {"$set": {"members.$.role": "admin"}})
    assert call(client, "DELETE", f"/forums/{channel.forum}", "bob").status_code == 403


def test_channel_deletion_can_be_finished_after_a_failure(client, db, channel, deleted_files, monkeypatch):
    def broken(_bucket):
        raise RuntimeError("storage is down")

    with monkeypatch.context() as patch:
        patch.setattr(cleanup, "storage_bucket", broken)
        assert call(client, "DELETE", f"/forums/{channel.forum}", "ann").status_code == 500
    assert client.get("/api/forums/math").status_code == 404  # hidden meanwhile
    assert call(client, "GET", f"/posts/{channel.post}", "bob").status_code == 404
    assert call(client, "DELETE", f"/forums/{channel.forum}", "ann").status_code == 200
    assert leftovers(db, channel) == {}


def test_deleting_a_comment_takes_replies_and_likes(client, db, channel, other):
    assert call(client, "DELETE", f"/comments/{channel.top}", "bob").status_code == 400
    assert call(client, "DELETE", f"/comments/{channel.top}", "ann").status_code == 200
    assert not {"threads", "comment_likes"} & set(leftovers(db, channel))
    assert db.posts.find_one({"_id": channel.post})["comment_count"] == 0


def test_deleting_a_reply_keeps_the_comment(client, db, channel):
    assert call(client, "DELETE", f"/comments/{channel.reply}", "bob").status_code == 200
    assert [c["_id"] for c in db.threads.find({"post_id": channel.post})] == [channel.top]
    assert db.comment_likes.count_documents({"comment_id": channel.reply}) == 0


def test_editing_a_post_updates_tags_and_chats(client, db, channel, other):
    response = call(client, "PUT", f"/posts/{channel.post}", "bob",
                    title="New title", content="Newer and longer content", type="question", tags=["New"])
    assert response.status_code == 200
    post = db.posts.find_one({"_id": channel.post})
    assert (post["tags"], post["tags_lower"]) == (["New"], ["new"])
    shared = db.messages.find_one({"_id": channel.message})["shared_post"]
    assert (shared["title"], shared["excerpt"]) == ("New title", "Newer and longer content")
    assert shared["forum"]["name"] == "math"
    assert db.conversations.find_one({"_id": channel.chat})["last_message"]["content"] == "Shared a post: New title"


def test_removing_a_photo_removes_it_from_chats(client, db, channel, deleted_files):
    url = image("post-images", "math-photo.png")
    assert call(client, "DELETE", f"/posts/{channel.post}/images", "bob", url=url).status_code == 200
    assert deleted_files == ["math-photo.png"]
    assert db.messages.find_one({"_id": channel.message})["shared_post"]["image"] is None


def test_renaming_a_channel_updates_chats(client, db, channel):
    assert call(client, "PATCH", f"/forums/{channel.forum}", "ann", name="Algebra").status_code == 200
    assert db.messages.find_one({"_id": channel.message})["shared_post"]["forum"] == {
        "name": "Algebra", "slug": "algebra"}


def test_making_a_channel_private_removes_it_from_outsiders_chats(client, db, channel, users):
    outsider = ObjectId()
    group = db.conversations.insert_one(
        {"participants": [ObjectId(users["ann"]), outsider], "type": "group"}).inserted_id
    db.messages.insert_one({"conversation_id": group, "sender_id": ObjectId(users["ann"]), "content": "look",
                            "created_at": NOW, "shared_post": {"post_id": channel.post, "title": "math post"}})
    assert call(client, "PATCH", f"/forums/{channel.forum}", "ann", visibility="private").status_code == 200
    assert "shared_post" not in db.messages.find_one({"conversation_id": group})
    assert "shared_post" in db.messages.find_one({"_id": channel.message})  # both are members


def test_channel_image_urls_cannot_be_typed_in(client, db, channel, other):
    call(client, "PATCH", f"/forums/{channel.forum}", "ann", avatar_url=image("channel-images", "art-icon.png"))
    assert db.forums.find_one({"_id": channel.forum})["avatar_url"].endswith("math-icon.png")


@pytest.mark.parametrize("content", [None, "", "   ", 5, "x" * 5001])
def test_bad_comment_text(client, channel, content):
    for method, path in (("POST", f"/comments/post/{channel.post}/comments"),
                         ("POST", f"/comments/{channel.top}/replies"), ("PATCH", f"/comments/{channel.top}")):
        assert call(client, method, path, "ann", content=content).status_code == 400


def test_edited_comments_do_not_reveal_the_old_text(app, db, channel):
    db.threads.update_one({"_id": channel.top}, {"$set": {
        "likes": 0, "created_at": NOW, "updated_at": NOW, "metadata": {"edited": True, "original_content": "secret"}}})
    with app.app_context():
        shown = Comment(db, None)._format_comment_response(db.threads.find_one({"_id": channel.top}))
    assert shown["metadata"] == {"edited": True}
