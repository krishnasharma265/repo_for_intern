from typing import Literal
from core.config import settings
from database.database import get_db
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from fastapi import APIRouter, Depends, status,HTTPException
from services.auth_service import exchange_mcp_token, hash_password,get_current_user,create_access_token,verify_password,require_commerce_scope
from schema.auth import TokenResponse,LoginRequest,RegisterRequest,TokenExchangeRequest

from starlette.concurrency import run_in_threadpool
from schema.user import  UserResponse
from models.user import User
from fastapi import Header
from core.permissions import Scope





router=APIRouter(prefix="/auth",tags=["Authentication"])


@router.post("/register",response_model=UserResponse,status_code=status.HTTP_201_CREATED)
async def register_user(
    data:RegisterRequest,
    db:AsyncSession=Depends(get_db)
):

    email=data.email.lower()
    result=await db.execute(
        select(User).where(User.email==email)
    )

    existing_user=result.scalar_one_or_none()

    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already registered"
        )

    hashed_password = await run_in_threadpool(
        hash_password,
        data.password
    )

    user = User(
        name=data.name,
        email=email,
        password_hash=hashed_password
    )

    try:
        db.add(user)
        await db.commit()

    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Unable to register user"
        )

    await db.refresh(user)

    return user


@router.post("/login",response_model=TokenResponse)
async def login(
    data:LoginRequest,
    target: Literal["commerce", "mcp"] = "commerce",
    db:AsyncSession=Depends(get_db)
):
    result=await db.execute(select(User).where(User.email==data.email.lower()))

    user=result.scalar_one_or_none()
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid email or password",
        headers={"WWW-Authenticate": "Bearer"}
    )

    if user is None:
        raise credentials_exception

    password_true = await run_in_threadpool(
    verify_password,
    data.password,
    user.password_hash
)

    if  not password_true :
        raise credentials_exception

    return {
        "access_token": create_access_token(
            user.id,
            audience=settings.MCP_TOKEN_AUDIENCE if target == "mcp" else settings.COMMERCE_TOKEN_AUDIENCE,
        ),
        "token_type": "bearer"
    }

@router.get("/me",response_model=UserResponse)
async def get_user(user:User=Depends(require_commerce_scope(Scope.PROFILE_READ))):

    return user


@router.post(
    "/token/exchange",
    response_model=TokenResponse
)
async def token_exchange(
    data: TokenExchangeRequest,

    service_secret: str = Header(
        alias="X-MCP-Service-Secret"
    ),

    db: AsyncSession = Depends(get_db)
):

    return await exchange_mcp_token(
        subject_token=data.subject_token,

        requested_scopes=data.scopes,

        service_secret=service_secret,

        db=db
    )