"""Runs the real app with a fake MongoDB and a fake Supabase.

The fakes go in before app.py is imported (it connects on import), so the
tests never touch the real services, even if backend/.env exists.
"""
import os
import time
from types import SimpleNamespace
from unittest import mock

os.environ.update(
    SUPABASE_URL="https://test.supabase.co",
    SUPABASE_JWT_SECRET="test-jwt-secret-that-is-long-enough-123",
    SUPABASE_KEY="test-service-key",
    SECRET_KEY="test-secret-key",
    MONGO_URI="mongodb://localhost/test",
    FRONTEND_URL="http://localhost:3000",
    EMAIL_FROM="test@example.com",
    AWS_REGION="us-east-1",
    ANTHROPIC_API_KEY="test-anthropic-key",
    DEBUG="False",
)

# pylint: disable=wrong-import-position
import jwt
import mongomock
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from gotrue.errors import AuthApiError

SUPABASE_EC_KEY = ec.generate_private_key(ec.SECP256R1())
MONGO_OPTIONS = {}


def _fake_mongo(uri, **options):
    MONGO_OPTIONS.update(options)
    return mongomock.MongoClient(uri)


_jwks = mock.Mock()
_jwks.return_value.get_signing_key.return_value.key = SUPABASE_EC_KEY.public_key()

with mock.patch("pymongo.MongoClient", _fake_mongo), mock.patch(
    "supabase.create_client", lambda *args: SimpleNamespace(auth=None)
), mock.patch("jwt.PyJWKClient", _jwks):
    import app as app_module

from routes import auth as auth_routes
from utils import auth_security, cache, cleanup, storage


def make_token(user="ann", key=None, algorithm="HS256", **claims):
    now = int(time.time())
    payload = {
        "sub": user,
        "aud": "authenticated",
        "iss": "https://test.supabase.co/auth/v1",
        "iat": now,
        "exp": now + 3600,
        "jti": "test",
        **claims,
    }
    key = os.environ["SUPABASE_JWT_SECRET"] if key is None else key
    return jwt.encode(payload, key, algorithm, headers={"kid": "test"})


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


class FakeSupabaseAuth:
    """Every account's password is "right"; "outage" makes Supabase fail."""

    def __init__(self):
        self.calls = 0
        self.unconfirmed = set()

    def sign_in_with_password(self, credentials):
        self.calls += 1
        if credentials["password"] == "outage":
            raise RuntimeError("Supabase is down")
        if credentials["password"] != "right":
            raise AuthApiError("Invalid login credentials", 400, "invalid_credentials")
        if credentials["email"] in self.unconfirmed:
            raise AuthApiError("Email not confirmed", 400, "email_not_confirmed")
        token = make_token(credentials["email"].split("@")[0])
        return SimpleNamespace(session=SimpleNamespace(access_token=token))


@pytest.fixture
def app():
    return app_module.app


@pytest.fixture
def db(app):
    return app.db


@pytest.fixture
def client(app):
    return app.test_client()


@pytest.fixture
def supabase_auth(app):
    return app.supabase.auth


@pytest.fixture(autouse=True)
def clean_state(app, monkeypatch):
    for name in app.db.list_collection_names():
        app.db[name].delete_many({})
    for store in (cache.user_ids, cache.hidden_forums, cache.popular_tags):
        store.clear()
    auth_security._valid_after.clear()
    for limiter in (auth_security.password_attempts, auth_security.code_emails):
        limiter._attempts.clear()
    app.supabase.auth = FakeSupabaseAuth()

    # Nothing may reach the network unless a test fakes the answer.
    def no_network(*_args, **_kwargs):
        raise AssertionError("A test tried to use the network")

    for method in ("get", "post", "put", "delete"):
        monkeypatch.setattr(auth_routes.requests, method, no_network)
    monkeypatch.setattr(auth_routes.boto3, "client", no_network)
    for module in (cleanup, storage):
        monkeypatch.setattr(module, "storage_bucket", no_network)


@pytest.fixture
def users(db):
    """Ann and Bob, both verified: {"ann": id, "bob": id}."""
    return {
        name: str(
            db.users.insert_one(
                {"email": f"{name}@x.co", "username": name, "supabase_id": name, "verified": True}
            ).inserted_id
        )
        for name in ("ann", "bob")
    }


@pytest.fixture
def deleted_files(monkeypatch):
    """Fake file storage; lists the files that were deleted."""
    deleted = []
    bucket = SimpleNamespace(remove=deleted.extend)
    for module in (cleanup, storage):
        monkeypatch.setattr(module, "storage_bucket", lambda _name: bucket)
    return deleted
