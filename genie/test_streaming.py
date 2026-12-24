import asyncio

from llm.provider import generate_streaming_response


async def on_text(delta: str):

    print(
        delta,
        end="",
        flush=True
    )


async def main():

    response = await generate_streaming_response(
        messages=[
            {
                "role": "user",
                "content": "Suggest five popular Indian foods."
            }
        ],
        on_text=on_text
    )

    print("\n\nGeneration completed")

    print(
        "Finish reason:",
        response.finish_reason
    )

    print(
        "Tool calls:",
        len(response.tool_calls)
    )


if __name__ == "__main__":

    asyncio.run(main())