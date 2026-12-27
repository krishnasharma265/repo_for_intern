from unittest.mock import AsyncMock

import httpx
import pytest
from openai import NotFoundError

from llm import provider


def test_mantle_model():
    model = "moonshotai.kimi-k2-thinking"
    for raw in (model, f' "{model}" ', f"'{model}'"):
        assert provider._mantle_model(raw) == model
    for raw in ("", '""', "two words", '"unterminated'):
        with pytest.raises(RuntimeError, match="ERGO_MODEL"):
            provider._mantle_model(raw)


@pytest.mark.asyncio
@pytest.mark.parametrize("generate", [provider.generate_response, provider.generate_streaming_response])
async def test_mantle_error_diagnostics(monkeypatch, caplog, generate):
    url = httpx.URL("https://bedrock-mantle.us-west-2.api.aws/v1/?key=private")
    error = NotFoundError(
        "Model does not exist: private",
        response=httpx.Response(404, request=httpx.Request("POST", url)),
        body={"code": "not_found_error"},
    )
    client = AsyncMock()
    client.base_url = url
    client.chat.completions.create.side_effect = error
    monkeypatch.setattr(provider, "client", client)
    monkeypatch.setattr(provider, "PROVIDER", "mantle")
    monkeypatch.setattr(provider, "MODEL", "moonshotai.kimi-k2-thinking")
    with pytest.raises(NotFoundError):
        await generate([{"role": "user", "content": "private"}])
    assert "provider=mantle region=us-west-2 model=moonshotai.kimi-k2-thinking" in caplog.text
    assert "/v1/chat/completions status=404 code=not_found_error" in caplog.text
    assert "Model does not exist" in caplog.text
    assert "private" not in caplog.text
