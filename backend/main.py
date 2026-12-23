from contextlib import asynccontextmanager

from fastapi import FastAPI, Depends, HTTPException,APIRouter

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from core.config import settings
from database.database import engine, get_db
from routes import auth,user
from routes.restaurant import router as restaurant_router
from routes.dish import router as dish_router
from routes.cart import router as cart_router


@asynccontextmanager
async def lifespan(app: FastAPI):

    yield

    await engine.dispose()


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="AI-powered food delivery and MCP platform",
    lifespan=lifespan
)

app.include_router(auth.router)
app.include_router(user.router)
app.include_router(restaurant_router)
app.include_router(dish_router)
app.include_router(cart_router)

@app.get("/")
async def root():

    return {
        "application": settings.APP_NAME,
        "status": "running",
        "version": "1.0.0"
    }


@app.get("/health")
async def health_check(
    db: AsyncSession = Depends(get_db)
):

    try:
        await db.execute(text("SELECT 1"))

        return {
            "status": "healthy",
            "database": "connected"
        }

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Database unavailable"
        )