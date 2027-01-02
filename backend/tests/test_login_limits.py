"""Limits on guessing passwords and emailed codes."""
from datetime import datetime, timedelta

import pytest

from routes import auth
from utils.auth_security import password_attempts


def post(client, route, **body):
    return client.post(f"/api/auth/{route}", json=body)


def signin(client, password, email="ann@x.co"):
    return post(client, "signin", email=email, password=password).status_code


def test_wrong_passwords_lock_the_account(client, users, supabase_auth):
    assert [signin(client, "wrong") for _ in range(10)] == [401] * 10
    calls = supabase_auth.calls
    assert signin(client, "right") == 429
    # The other routes that check a password aren't a way around it.
    assert post(client, "signup", email="ann@x.co", username="ann", password="right").status_code == 429
    assert post(client, "resend-verification", email="ann@x.co", password="right").status_code == 429
    assert supabase_auth.calls == calls
    assert signin(client, "right", "bob@x.co") == 200


def test_lock_ends(client, users, monkeypatch):
    for _ in range(10):
        signin(client, "wrong")
    monkeypatch.setattr(password_attempts, "window", 0)
    assert signin(client, "right") == 200


def test_right_password_clears_the_count(client, users):
    for _ in range(3):
        assert [signin(client, "wrong") for _ in range(9)] == [401] * 9
        assert signin(client, "right") == 200


def test_supabase_outage_does_not_lock_anyone_out(client, users):
    assert [signin(client, "outage") for _ in range(12)] == [500] * 12
    assert signin(client, "right") == 200


@pytest.fixture
def pending(db, users, supabase_auth, monkeypatch):
    """Bob still has to enter the code 012345. Returns the codes emailed later."""
    supabase_auth.unconfirmed.add("bob@x.co")
    db.users.update_one({"username": "bob"}, {"$set": {
        "verified": False,
        "verification_code": "012345",
        "verification_code_expiry": datetime.utcnow() + timedelta(minutes=10),
    }})
    sent = []
    monkeypatch.setattr(auth, "send_verification_email", lambda _email, code: sent.append(code) or True)

    class Updated:
        status_code = 200

    monkeypatch.setattr(auth.requests, "put", lambda *_args, **_kwargs: Updated())
    return sent


def verify(client, code):
    return post(client, "verify-email", email="bob@x.co", code=code).status_code


def resend(client):
    return post(client, "resend-verification", email="bob@x.co", password="right").status_code


def minutes_left(db, minutes):
    db.users.update_one({"username": "bob"}, {"$set": {
        "verification_code_expiry": datetime.utcnow() + timedelta(minutes=minutes)}})


def test_right_code(client, db, pending):
    assert verify(client, "012345") == 200
    bob = db.users.find_one({"username": "bob"})
    assert bob["verified"] and not [key for key in bob if key.startswith("verification")]


def test_expired_code(client, db, pending):
    minutes_left(db, -1)
    assert verify(client, "012345") == 400


def test_code_dies_after_five_wrong_guesses(client, db, pending, capsys):
    assert [verify(client, "999999") for _ in range(5)] == [400] * 5
    assert verify(client, "012345") == 429
    assert "012345" not in capsys.readouterr().out
    assert resend(client) == 429  # has to wait a minute
    minutes_left(db, 5)
    assert resend(client) == 200
    assert verify(client, pending[-1]) == 200


def test_five_code_emails_an_hour(client, db, pending):
    statuses = []
    for _ in range(6):
        minutes_left(db, 5)
        statuses.append(resend(client))
    assert statuses == [200] * 5 + [429]
    assert len(pending) == 5


def test_waking_the_server_needs_no_account(client):
    assert client.get("/api/health").status_code == 204
