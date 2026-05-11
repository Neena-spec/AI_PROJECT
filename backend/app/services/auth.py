import hashlib
import hmac
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer


security = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class DemoUser:
    email: str
    name: str
    role: str
    salt: str
    password_hash: str


USERS: dict[str, DemoUser] = {
    "admin@logirisk.ai": DemoUser(
        email="admin@logirisk.ai",
        name="Avery Admin",
        role="Admin",
        salt="admin-demo-salt",
        password_hash="954396b2ea095570620ed1424f7cf1fb73f4947271858221b3f5d3be928c9085",
    ),
    "planner@logirisk.ai": DemoUser(
        email="planner@logirisk.ai",
        name="Blake Planner",
        role="Business user",
        salt="business-demo-salt",
        password_hash="fb012ee631118c102c14a70216a0637f11bcb8f1771bb3869cd4a28c204937ba",
    ),
}

ACTIVE_TOKENS: dict[str, tuple[DemoUser, datetime]] = {}
TOKEN_TTL_HOURS = 8


def _hash_password(password: str, salt: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 120_000).hex()


def authenticate(email: str, password: str) -> tuple[str, DemoUser] | None:
    user = USERS.get(email.lower())
    if not user:
        return None

    candidate = _hash_password(password, user.salt)
    if not hmac.compare_digest(candidate, user.password_hash):
        return None

    token = secrets.token_urlsafe(32)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=TOKEN_TTL_HOURS)
    ACTIVE_TOKENS[token] = (user, expires_at)
    return token, user


def current_user(credentials: HTTPAuthorizationCredentials | None = Depends(security)) -> DemoUser:
    if not credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")

    session = ACTIVE_TOKENS.get(credentials.credentials)
    if not session:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")

    user, expires_at = session
    if expires_at < datetime.now(timezone.utc):
        ACTIVE_TOKENS.pop(credentials.credentials, None)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")

    return user


def require_admin(user: DemoUser = Depends(current_user)) -> DemoUser:
    if user.role != "Admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin role required")
    return user


def to_public_user(user: DemoUser) -> dict[str, str]:
    return {"email": user.email, "name": user.name, "role": user.role}
