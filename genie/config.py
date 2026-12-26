from dotenv import load_dotenv
from pydantic_settings import BaseSettings

load_dotenv(override=True)


class GenieSettings(BaseSettings):
    LLM_PROVIDER: str = "mantle"

    AWS_BEARER_TOKEN_BEDROCK: str = ""
    AWS_REGION: str = ""
    ERGO_MODEL: str = ""
    MANTLE_BASE_URL: str = ""
    GENIE_APP_NAME: str = "Genie"
    GENIE_PORT: int = 8002

    GROQ_API_KEY: str
    LLM_MODEL: str = "openai/gpt-oss-120b"

    MCP_SERVER_URL: str
    COMMERCE_API_URL: str = "http://127.0.0.1:8000"

    MAX_AGENT_ITERATIONS: int = 10

    LLM_TEMPERATURE: float = 0.2
    LLM_TIMEOUT: int = 60


settings = GenieSettings()