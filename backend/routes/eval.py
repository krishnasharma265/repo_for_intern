from decimal import Decimal
from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool
from secrets import token_urlsafe
from core.config import settings
from database.database import get_db
from models.user import User, UserProfile
from models.enums import UserDiet
from services.auth_service import create_access_token, hash_password
from services.user_service import normalize_allergens
from services.restaurant_service import supported_city

router=APIRouter(prefix='/api/eval',tags=['Evaluation'])
CENTERS={'Bengaluru':(12.9716,77.5946),'Mumbai':(19.076,72.8777),'Delhi':(28.6139,77.209),'Hyderabad':(17.385,78.4867),'Pune':(18.5204,73.8567),'Chennai':(13.0827,80.2707)}
class EvalProfile(BaseModel):
    diet: UserDiet
    allergens: list[str]=Field(default_factory=list,max_length=30)
    city: str=Field(min_length=1,max_length=50)
    budget: Decimal=Field(default=Decimal('500'),gt=0,max_digits=10,decimal_places=2)

@router.post('/token')
async def token(data: EvalProfile,db: AsyncSession=Depends(get_db)):
    if not settings.EVAL_ENABLED: raise HTTPException(404,'Evaluation disabled')
    city = await supported_city(db, data.city)
    if city not in CENTERS: raise HTTPException(422,'Unsupported city')
    allergens=normalize_allergens(data.allergens)
    user=User(id=uuid4(),name='Evaluation User',email=f'eval-{uuid4().hex}@example.com',password_hash=await run_in_threadpool(hash_password,token_urlsafe(32)),is_eval_user=True)
    db.add(user); await db.flush()
    lat,lng=CENTERS[city]
    db.add(UserProfile(user_id=user.id,diet=data.diet,allergens=allergens,budget=data.budget,city=city,address='Evaluation address',latitude=lat,longitude=lng))
    await db.commit()
    return {'token':create_access_token(user.id,audience=settings.MCP_TOKEN_AUDIENCE)}
