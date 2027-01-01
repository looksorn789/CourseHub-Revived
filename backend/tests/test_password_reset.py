"""Reset links work once, and a reset ends the sessions from before it."""
import time

import pytest
import requests

from conftest import bearer, make_token
from chat_socket import socketio
from routes import auth
from utils import auth_security


class Answer:
    def __init__(self, status_code):
        self.status_code = status_code
        self.text = ""


@pytest.fixture
def supabase_answers(monkeypatch):
    """What Supabase says to password changes; tests can swap the answer."""
    state = {"answer": Answer(200)}

    def put(*_args, **_kwargs):
        if isinstance(state["answer"], Exception):
            raise state["answer"]
        return state["answer"]

    monkeypatch.setattr(auth.requests, "put", put)
    return state


@pytest.fixture
def new_link(client, users, monkeypatch, supabase_answers):
    links = []
    monkeypatch.setattr(auth, "send_reset_email", lambda _email, token: links.append(token))

    def request_link():
        assert client.post("/api/auth/request-reset-password", json={"email": "ann@x.co"}).status_code == 200
        return links[-1]

    return request_link


def reset(client, link):
    return client.post(f"/api/auth/reset-password/{link}", json={"password": "new"}).status_code


def profile(client, token):
    return client.get("/api/profile/user", headers=bearer(token))


def test_link_works_once(client, new_link):
    link = new_link()
    assert [reset(client, link), reset(client, link)] == [200, 400]


def test_newer_link_replaces_older(client, new_link):
    older, newer = new_link(), new_link()
    assert [reset(client, older), reset(client, newer)] == [400, 200]


def test_link_survives_a_failed_reset(client, new_link, supabase_answers):
    link, token = new_link(), make_token(iat=int(time.time()) - 60)
    for failure, status in ((Answer(422), 400), (requests.exceptions.Timeout(), 500)):
        supabase_answers["answer"] = failure
        assert reset(client, link) == status
    assert profile(client, token).status_code == 200  # still signed in
    supabase_answers["answer"] = Answer(200)
    assert reset(client, link) == 200


def test_forged_link(client, new_link):
    new_link()
    assert reset(client, "forged") == 400


def test_reset_ends_older_sessions(app, client, new_link):
    minute_ago = int(time.time()) - 60
    old, bobs = make_token(iat=minute_ago), make_token("bob", iat=minute_ago)
    old_chat = socketio.test_client(app, auth={"token": old})
    bobs_chat = socketio.test_client(app, auth={"token": bobs})
    assert old_chat.is_connected() and bobs_chat.is_connected()

    assert reset(client, new_link()) == 200

    response = profile(client, old)
    assert (response.status_code, response.json["error"]) == (401, "session_ended")
    assert not old_chat.is_connected()
    assert not socketio.test_client(app, auth={"token": old}).is_connected()
    # Signing in again works, and nobody else is signed out.
    assert profile(client, make_token()).status_code == 200
    assert socketio.test_client(app, auth={"token": make_token()}).is_connected()
    assert profile(client, bobs).status_code == 200
    assert bobs_chat.is_connected()
    # Still ended once the in-memory copy is gone, e.g. after a restart.
    auth_security._valid_after.clear()
    assert profile(client, old).status_code == 401


def test_private_fields_are_never_returned(client, db, new_link):
    reset(client, new_link())
    new_link()
    db.users.update_one({"username": "ann"}, {"$set": {"profile_completed": True}})
    response = client.post("/api/profile", json={"firstName": "Ann"}, headers=bearer(make_token()))
    assert response.status_code == 200
    assert not {"password", "password_reset_id", "sessions_valid_after"} & set(response.json["user"])
