from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from pydantic import HttpUrl, field_validator
from pydantic_settings import BaseSettings

load_dotenv(Path(__file__).resolve().parents[2] / ".env", override=False)


class Settings(BaseSettings):

    APP_ENV: str = "development"

    CHECKOUT_PUBLIC_BASE_URL: HttpUrl = HttpUrl("http://localhost:5173")

    @field_validator("CHECKOUT_PUBLIC_BASE_URL")
    @classmethod
    def frontend_origin(cls, url: HttpUrl) -> HttpUrl:
        if (url.username or url.password or url.query or url.fragment or url.path != "/"
                or (url.scheme != "https" and url.host not in {"localhost", "127.0.0.1", "[::1]"})):
            raise ValueError("Use an HTTPS frontend origin or loopback HTTP")
        return url

    # MCP Server
    MCP_SERVER_NAME: str = "Twiggy MCP Server"
    MCP_HOST: str = "127.0.0.1"
    MCP_PORT: int = 8001
    MCP_SERVER_URL: str
    MCP_SERVICE_SECRET: str   
    # Commerce API
    COMMERCE_API_URL: str
    HTTP_TIMEOUT: float = 30.0

    # Authentication
    JWT_SECRET_KEY: str
    JWT_ALGORITHM: str 
    JWT_ISSUER: str = "twiggy-auth"

    MCP_TOKEN_AUDIENCE: str = "twiggy-mcp"
    COMMERCE_TOKEN_AUDIENCE: str = "twiggy-commerce"
    MCP_ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    AUTH_SERVER_URL: str

    OAUTH_ENABLED: bool = False

    OAUTH_SERVER_URL: str 

    OAUTH_ISSUER: str 

    OAUTH_RESOURCE_URL: str

    OAUTH_INTERNAL_SERVICE_KEY: str = ""

    OAUTH_REQUEST_TIMEOUT: float = 5.0

@lru_cache
def get_settings() :

    return Settings()


settings = get_settings()