"""Email/password auth. Passwords are hashed; tokens are HMAC-signed."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
import secrets
import time

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.user import User

TOKEN_TTL_SECONDS = 60 * 60 * 24 * 14
PBKDF2_ROUNDS = 200_000


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt.encode("utf-8"), PBKDF2_ROUNDS
    )
    return f"pbkdf2${salt}${digest.hex()}"


def verify_password(password: str, stored: str | None) -> bool:
    if not stored or not stored.startswith("pbkdf2$"):
        return False
    try:
        _, salt, expected = stored.split("$", 2)
    except ValueError:
        return False
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt.encode("utf-8"), PBKDF2_ROUNDS
    )
    return hmac.compare_digest(digest.hex(), expected)


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip("=")


def _b64decode(value: str) -> bytes:
    pad = "=" * (-len(value) % 4)
    return base64.urlsafe_b64decode(value + pad)


def issue_token(user_id: int) -> str:
    payload = _b64(
        json.dumps(
            {"sub": user_id, "exp": int(time.time()) + TOKEN_TTL_SECONDS},
            separators=(",", ":"),
        ).encode("utf-8")
    )
    secret = get_settings().auth_secret.encode("utf-8")
    sig = hmac.new(secret, payload.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{payload}.{sig}"


def read_token(token: str) -> int:
    try:
        payload, sig = token.split(".", 1)
    except ValueError as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Invalid token") from exc
    secret = get_settings().auth_secret.encode("utf-8")
    expected = hmac.new(secret, payload.encode("ascii"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, sig):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    try:
        data = json.loads(_b64decode(payload))
        user_id = int(data["sub"])
        exp = int(data["exp"])
    except (KeyError, TypeError, ValueError, json.JSONDecodeError) as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Invalid token") from exc
    if exp < time.time():
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Session expired")
    return user_id


_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def normalize_email(email: str) -> str | None:
    value = email.strip().lower()
    if not value or len(value) > 255 or not _EMAIL.match(value):
        return None
    return value


def _unique_username(db: Session, email: str) -> str:
    local = email.split("@", 1)[0]
    base = re.sub(r"[^a-z0-9]+", "", local)[:70] or "user"
    if len(base) < 2:
        base = "user"
    candidate = base
    suffix = 2
    while db.scalar(select(User.id).where(func.lower(User.username) == candidate)):
        candidate = f"{base}{suffix}"[:80]
        suffix += 1
    return candidate


def signup(db: Session, *, email: str, password: str, name: str) -> User:
    key = normalize_email(email)
    if key is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Enter a valid email")
    if len(password) < 6:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, detail="Password must be at least 6 characters"
        )
    existing = db.scalar(select(User).where(func.lower(User.email) == key))
    if existing:
        raise HTTPException(status.HTTP_409_CONFLICT, detail="Email is already registered")
    display = name.strip() or key.split("@", 1)[0]
    user = User(
        name=display[:120],
        username=_unique_username(db, key),
        email=key,
        password_hash=hash_password(password),
        role="USER",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def login(db: Session, *, email: str, password: str) -> User:
    key = normalize_email(email)
    user = (
        db.scalar(select(User).where(func.lower(User.email) == key)) if key else None
    )
    if not user or not verify_password(password, user.password_hash):
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, detail="Incorrect email or password"
        )
    return user
