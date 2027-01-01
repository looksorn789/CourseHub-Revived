"""Sign-in attempt limits and ending sessions after a password reset.

Attempts and the session cache are kept in memory, like utils/cache.py: fine
while the backend runs as a single worker, but they need a shared store
(e.g. Redis) before adding a second one.
"""
import time
from collections import deque
from threading import Lock

from flask import current_app

from utils.cache import TTLCache


class AttemptLimiter:
    """Allows `limit` attempts per key in any `window` seconds."""

    def __init__(self, limit: int, window: float):
        self.limit = limit
        self.window = window
        self._attempts = {}
        self._lock = Lock()

    def allow(self, key) -> bool:
        """Count an attempt. False (and not counted) if the key is over the limit."""
        now = time.monotonic()
        with self._lock:
            attempts = self._attempts.setdefault(key, deque())
            while attempts and attempts[0] <= now - self.window:
                attempts.popleft()
            if len(attempts) >= self.limit:
                return False
            attempts.append(now)
            return True

    def undo(self, key) -> None:
        """Take back the latest attempt, e.g. when it failed on our side."""
        with self._lock:
            if self._attempts.get(key):
                self._attempts[key].pop()

    def reset(self, key) -> None:
        with self._lock:
            self._attempts.pop(key, None)


# Keyed by the email of an existing account, so they can't grow without bound.
password_attempts = AttemptLimiter(limit=10, window=15 * 60)
code_emails = AttemptLimiter(limit=5, window=60 * 60)

# Supabase id -> time (epoch seconds) before which that user's tokens are void.
_valid_after = TTLCache(ttl=300)


def end_sessions(supabase_id: str) -> None:
    """Void every access token issued to this user until now."""
    cutoff = int(time.time())
    current_app.db["users"].update_one(
        {"supabase_id": supabase_id}, {"$set": {"sessions_valid_after": cutoff}}
    )
    _valid_after.set(supabase_id, cutoff)


def is_session_ended(claims: dict) -> bool:
    """True if the (already verified) token is from before the last reset."""
    supabase_id = claims.get("sub")
    cutoff = _valid_after.get(supabase_id)
    if cutoff is None:
        user = current_app.db["users"].find_one(
            {"supabase_id": supabase_id}, {"sessions_valid_after": 1}
        ) or {}
        cutoff = _valid_after.set(supabase_id, user.get("sessions_valid_after") or 0)
    return claims.get("iat", 0) < cutoff
