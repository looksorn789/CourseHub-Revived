"""Which tokens are accepted, and which routes work without one."""
import os
import re
import time

import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec

from conftest import MONGO_OPTIONS, SUPABASE_EC_KEY, bearer, make_token

# Everything else must answer 401 without a token. Only add a route here if
# anyone on the internet may use it.
PUBLIC_ROUTES = {
    ("POST", "/api/auth/signup"),
    ("POST", "/api/auth/signin"),
    ("POST", "/api/auth/verify-email"),
    ("POST", "/api/auth/resend-verification"),
    ("POST", "/api/auth/request-reset-password"),
    ("POST", "/api/auth/reset-password/<token>"),
    ("GET", "/api/health"),  # an empty answer
    ("GET", "/api/forums/"),
    ("GET", "/api/forums/<forum_identifier>"),
    ("GET", "/api/posts/forum/<forum_id>"),
}


def api_routes(app):
    return {
        (method, rule.rule)
        for rule in app.url_map.iter_rules()
        if rule.rule.startswith("/api")
        for method in rule.methods - {"HEAD", "OPTIONS"}
    }


def test_every_other_route_needs_a_token(app, client):
    unprotected = []
    for method, rule in sorted(api_routes(app) - PUBLIC_ROUTES):
        path = re.sub(r"<[^>]+>", "0" * 24, rule)
        status = client.open(path, method=method, json={}).status_code
        if status != 401:
            unprotected.append(f"{method} {rule} -> {status}")
    assert not unprotected


def test_public_list_has_no_leftovers(app):
    assert not PUBLIC_ROUTES - api_routes(app)


def profile_status(client, token):
    return client.get("/api/profile/user", headers=bearer(token)).status_code


def test_supabase_tokens_work(client, users):
    assert profile_status(client, make_token()) == 200
    assert profile_status(client, make_token(key=SUPABASE_EC_KEY, algorithm="ES256")) == 200


def test_new_tokens_work_when_our_clock_is_slow(client, users):
    assert profile_status(client, make_token(iat=int(time.time()) + 10)) == 200


def public_key_pem():
    return SUPABASE_EC_KEY.public_key().public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    )


def forged_with_public_key():
    """Signed with Supabase's public key as if it were the shared secret."""
    real = jwt.algorithms.HMACAlgorithm.prepare_key
    jwt.algorithms.HMACAlgorithm.prepare_key = lambda self, key: key
    try:
        return make_token(key=public_key_pem())
    finally:
        jwt.algorithms.HMACAlgorithm.prepare_key = real


@pytest.mark.parametrize(
    "make",
    [
        lambda: make_token(key="a-guessed-secret-that-is-long-enough"),
        lambda: make_token(key=ec.generate_private_key(ec.SECP256R1()), algorithm="ES256"),
        forged_with_public_key,
        lambda: make_token(key="", algorithm="none"),
        lambda: make_token(key=os.environ["SUPABASE_JWT_SECRET"], algorithm="HS512"),
        lambda: make_token(exp=int(time.time()) - 60),
        lambda: make_token(iat=int(time.time()) + 120),
        lambda: make_token(aud="anon"),
        lambda: make_token(iss="https://evil.example/auth/v1"),
        lambda: "not-a-token",
    ],
    ids=["wrong secret", "wrong EC key", "public key as secret", "unsigned", "other algorithm",
         "expired", "from the future", "wrong audience", "wrong issuer", "garbage"],
)
def test_bad_tokens_are_refused(client, users, make):
    assert profile_status(client, make()) in (401, 422)


def test_database_certificate_is_checked():
    assert MONGO_OPTIONS["tls"] is True
    assert os.path.exists(MONGO_OPTIONS["tlsCAFile"])
    assert not {"tlsInsecure", "tlsAllowInvalidCertificates", "tlsAllowInvalidHostnames"} & set(MONGO_OPTIONS)
