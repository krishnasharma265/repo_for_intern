from collections.abc import AsyncGenerator
import fastapi
from sqlalchemy.ext.asyncio import (
    create_async_engine,
    async_sessionmaker,
    AsyncSession
)
from sqlalchemy.orm import DeclarativeBase
from core.config import settings


engine = create_async_engine(
    settings.DATABASE_URL,
    echo=False,
    pool_pre_ping=True,
    pool_size=10,
    max_overflow=20,
    pool_timeout=30,
    pool_recycle=1800
)


SessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False
)



Base=DeclarativeBase()
# class Base(DeclarativeBase):
#     pass


async def get_db() -> AsyncGenerator[AsyncSession, None]:

    async with SessionLocal() as session:

        try:
            yield session

        except Exception:
            await session.rollback()
            raise