from dotenv import load_dotenv
from functools import lru_cache
from decimal import Decimal
from pydantic import PositiveFloat
from pydantic_settings import BaseSettings,SettingsConfigDict

# Base_Dir=Path(__file__).resolve().parents[3]
load_dotenv(override=False)


class Settings(BaseSettings):

    # Application
    APP_NAME: str = "Twiggy Genie"
    APP_ENV: str = "development"
    DEBUG: bool = False

    # Database
    DATABASE_URL: str

    # Authentication
    JWT_SECRET_KEY: str
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    JWT_ISSUER: str = "twiggy-auth"

    COMMERCE_TOKEN_AUDIENCE: str = "twiggy-commerce"
    MCP_SERVICE_SECRET: str

    DELEGATED_TOKEN_EXPIRE_SECONDS: int = 120
    MCP_TOKEN_AUDIENCE: str = "twiggy-mcp"

    MCP_ACCESS_TOKEN_EXPIRE_MINUTES: int = 15

    # AI
    GROQ_API_KEY: str = ""
    LLM_MODEL: str = ""

    # MCP
    MCP_SERVER_URL: str 

    # Commerce
    DEFAULT_USER_BUDGET: Decimal = Decimal("500")
    HIGH_VALUE_ORDER_THRESHOLD: Decimal = Decimal("2000")
    CONFIRMATION_EXPIRY_SECONDS: int = 300

    # Delivery
    DELIVERY_SPEED_KMPH: PositiveFloat = 25
    ROAD_DISTANCE_FACTOR: PositiveFloat = 1.3

    # Simulator
    ORDER_STATUS_INTERVAL_SECONDS: int = 20

    # Evaluation
    EVAL_ENABLED: bool = False


    OAUTH_ENABLED: bool = False

    OAUTH_SERVER_URL: str 

    OAUTH_ISSUER: str 

    OAUTH_RESOURCE_URL: str

    OAUTH_INTERNAL_SERVICE_KEY: str = ""

    OAUTH_REQUEST_TIMEOUT: float = 5.0
    # model_config=SettingsConfigDict(
    #     env_file=Base_Dir/".env",
    #     env_file_encoding="utf-8",
    #     extra="ignore"
    # )


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()

