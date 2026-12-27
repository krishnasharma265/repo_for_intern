import logging
import re
from ipaddress import ip_address
from urllib.parse import urlsplit

import httpx2
from dotenv import load_dotenv
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

load_dotenv(override=False)


class GenieSettings(BaseSettings):

    model_config = SettingsConfigDict(
        extra="ignore",
        case_sensitive=True,
        hide_input_in_errors=True,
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

    @field_validator("MCP_SERVER_URL")
    @classmethod
    def validate_mcp_url(cls, value: str) -> str:
        clean = value.strip()
        if len(clean) >= 2 and clean[0] in ("'", '"') and clean[-1] == clean[0]:
            clean = clean[1:-1].strip()

        if not re.match(r"^https?://", clean, re.IGNORECASE):
            raise ValueError("Missing or unsupported protocol. Use http:// or https://")

        try:
            parts = urlsplit(clean)
            url = httpx2.URL(clean)
            if (
                not url.host
                or parts.username is not None or parts.netloc.endswith(":")
                or parts.port == 0 or "#" in clean or re.search(r"%(?![0-9a-fA-F]{2})", clean)
                or re.search(r"""[\s\x00-\x1f\x7f"'\\]""", clean)
            ):
                raise ValueError
            host = url.raw_host.decode("ascii").removesuffix(".")
            if ":" in host or re.fullmatch(r"[0-9.]+", host):
                ip_address(host)
            elif len(host) > 253 or not all(
                re.fullmatch(r"[a-z0-9](?:[a-z0-9_-]{0,61}[a-z0-9])?", label)
                for label in host.split(".")
            ):
                raise ValueError
        except (ValueError, httpx2.InvalidURL):
            raise ValueError(
                "Expected an absolute HTTP or HTTPS MCP URL with a valid host "
                "and no credentials, fragment or embedded whitespace"
            ) from None

        if clean != value:
            logging.getLogger(__name__).warning("Removed outer whitespace or quotes from MCP_SERVER_URL")
        return str(url)

    # Agent configuration
    MAX_AGENT_ITERATIONS: int = 10

    # LLM configuration
    LLM_TEMPERATURE: float = 0.2
    LLM_TIMEOUT: int = 60


settings = GenieSettings()
