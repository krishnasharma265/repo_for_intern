from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, Depends, HTTPException,APIRouter

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from core.config import settings
from database.database import engine, get_db
from routes import auth,user
from routes.eval import router as eval_router
from routes.restaurant import router as restaurant_router
from routes.dish import router as dish_router
from routes.cart import router as cart_router
from routes.confirmation import router as confirmation_router
from routes.order import router as order_router
import asyncio
from workers.order_simulator import run_order_simulator
from routes.genie import router as genie_router


@asynccontextmanager
async def lifespan(app: FastAPI):

    # Vercel serverless deployment
    if settings.APP_ENV.lower() == "production":
        yield
        return

    # Local development and Docker
    simulator_task = asyncio.create_task(
        run_order_simulator()
    )

    app.state.simulator_task = simulator_task

    try:
        yield

    finally:
        simulator_task.cancel()

        with suppress(asyncio.CancelledError):
            await simulator_task

            
app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="AI-powered food delivery and MCP platform",
    lifespan=lifespan
)

app.include_router(auth.router)
app.include_router(eval_router)
app.include_router(user.router)
app.include_router(restaurant_router)
app.include_router(dish_router)
app.include_router(cart_router)
app.include_router(confirmation_router)
app.include_router(order_router)
app.include_router(genie_router)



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