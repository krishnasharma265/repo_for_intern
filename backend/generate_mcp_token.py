from uuid import UUID

from core.config import settings
from services.auth_service import create_access_token


user_id = UUID(
    input("Enter existing user UUID: ")
)

token = create_access_token(
    user_id=user_id,
    audience=settings.MCP_TOKEN_AUDIENCE
)

print(token)