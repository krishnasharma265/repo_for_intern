from groq import AsyncGroq

from genie.config import settings


client = AsyncGroq(
    api_key=settings.GROQ_API_KEY,
    timeout=settings.LLM_TIMEOUT
)


async def generate_response(
    messages: list,
    tools: list | None = None
):

    payload = {
        "model": settings.LLM_MODEL,
        "messages": messages,
        "temperature": settings.LLM_TEMPERATURE
    }

    if tools:

        payload["tools"] = tools
        payload["tool_choice"] = "auto"

    response = await client.chat.completions.create(
        **payload
    )

    return response.choices[0].message