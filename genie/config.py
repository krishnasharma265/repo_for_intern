from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict

load_dotenv(override=False)


class GenieSettings(BaseSettings):

    model_config = SettingsConfigDict(
        extra="ignore",
        case_sensitive=True
    )

    # Application
    GENIE_APP_NAME: str = "Genie"
    GENIE_PORT: int = 8002

    # LLM provider
    LLM_PROVIDER: str = "mantle"

    # Mantle configuration
    AWS_BEARER_TOKEN_BEDROCK: str = ""
    AWS_REGION: str = ""
    ERGO_MODEL: str = ""
    MANTLE_BASE_URL: str = ""

    # Groq configuration
    GROQ_API_KEY: str = ""
    LLM_MODEL: str = "openai/gpt-oss-120b"

    # Service URLs
    MCP_SERVER_URL: str
    COMMERCE_API_URL: str = "http://127.0.0.1:8000"

    # Agent configuration
    MAX_AGENT_ITERATIONS: int = 10

    # LLM configuration
    LLM_TEMPERATURE: float = 0.2
    LLM_TIMEOUT: int = 60


settings = GenieSettings()