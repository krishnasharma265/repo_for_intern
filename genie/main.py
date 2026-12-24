from fastapi import FastAPI

from config import settings
from routes.chat import router as chat_router


app = FastAPI(
    title=settings.GENIE_APP_NAME,
    version="1.0.0",
    description="Twiggy AI Food Ordering Agent"
)


app.include_router(chat_router)


@app.get("/health")
async def health_check():

    return {
        "service": "Genie",
        "status": "healthy"
    }