from pwdlib import PasswordHash
from datetime import datetime, timedelta, timezone
import jwt
from uuid import UUID
from models.user import User
from database.database import get_db
from jwt.exceptions import InvalidTokenError

from core.config import settings
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession

password_hasher=PasswordHash.recommended()


def hash_password(password:str):
    return password_hasher.hash(password)

def verify_password(password:str,hashed_password:str):
    return password_hasher.verify(password,hashed_password)

def create_access_token(user_id):

    now = datetime.now(timezone.utc)

    payload = {
        "sub": str(user_id),
        "iat": now,
        "exp": now + timedelta(
            minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES
        ),
        "type": "access"
    }

    return jwt.encode(
        payload,
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM
    )

def decode_access_token(token:str):
    payload=jwt.decode(
        token,
        settings.JWT_SECRET_KEY,
        algorithms=[settings.JWT_ALGORITHM],
        options={
            "require": ["sub", "exp", "iat", "type"]
        }
    )

    if payload["type"] != "access":
        raise InvalidTokenError("Invalid token type")

    return payload


bearer_scheme = HTTPBearer(auto_error=False)

async def get_current_user(db: AsyncSession=Depends(get_db),credentials:HTTPAuthorizationCredentials=Depends(bearer_scheme)
        ):

    
    credentials_exception = HTTPException(
        status_code=401,
        detail="Invalid or expired access token",
        headers={"WWW-Authenticate": "Bearer"}
    )
    if credentials is None:
        raise credentials_exception


    try:

        payload = decode_access_token(
            credentials.credentials
        )

        user_id = UUID(payload["sub"])

    except (InvalidTokenError, ValueError, KeyError):
        raise credentials_exception

    user = await db.get(User, user_id)

    if user is None:
        raise credentials_exception

    return user

