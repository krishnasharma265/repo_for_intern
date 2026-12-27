# Following a Genie turn

Open the web app, sign in, complete a delivery profile and start a conversation. Try “Show me vegetarian dishes in Mumbai under ₹300”, then “Add one of the second dish”, “Make that two” and “Review my cart”. Check the dish and restaurant in the cart before confirming. Multi-turn references depend on the model resolving them correctly.

## Execution

1. React sends `message` and an optional `session_id` to `POST /api/genie/chat/stream`. The proxy strips `/api/genie`. The [chat router](../genie/routes/chat.py) also supports non-streaming `POST /chat/`. Both require the MCP bearer and use Commerce for session access.
2. Commerce loads up to ten recent user turns and the last message ID. Genie prepends the system prompt. The [adapter](../genie/mcp_client/adapter.py) follows discovery cursors, filters the tools and turns MCP input schemas into model function parameters.
3. The [engine](../genie/agent/engine.py) sends messages and functions to the configured model. A text answer can end the turn. A tool call goes through permission, JSON and schema checks. Multiple calls can run in one round. Results go back as tool messages. Ten rounds is the default maximum.
4. Cart changes invalidate old checkout reviews. A definitive rejection stops the batch. Authentication failures, temporary failures and uncertain writes get separate handling. On an uncertain mutation the [cart handler](../genie/agent/cart.py) reads the cart once. The current quantity can help the customer decide what to do next. A matching quantity alone cannot establish which request committed.
5. On a completed turn, Commerce validates the message sequence and expected last message ID before storing it. A failed or exhausted turn does not become saved history. A completed response can still fail to save. Check the final memory_saved field.

A final answer requires visible, nonblank text. Genie excludes model reasoning from answers and history. If Mantle returns an empty stop after a tool result on `POST /chat/`, Genie makes one internal streaming request with tools disabled. If that also fails to produce text, the turn fails without saving. Earlier tool effects still apply.

Dish search can verify vegetarian options. The catalog cannot establish whether a kitchen is exclusively vegetarian.

## MCP diagnostics

Set MCP_SERVER_URL to an absolute HTTP or HTTPS endpoint such as `http://mcp_server:8001/mcp` in Docker. On Vercel use the public HTTPS endpoint including `/mcp`. Process environment values take precedence over dotenv. Genie trims outer whitespace and one matching pair of quotes, then rejects invalid URLs at startup. Startup diagnostics show the scheme, host and standard MCP path. Custom paths and query values are hidden. An UnsupportedProtocol error occurs before receiving an HTTP response. Check the effective endpoint and the deployment environment first.

Genie creates a separate httpx2 client per turn for MCP SDK 2.4.1. Commerce sessions still use httpx. The SDK merges MCP headers into client defaults and negotiates the protocol during initialization. A 401 with authorization_present=True means the request carried a header. Check token freshness, MCP audience, issuer and the configured MCP endpoint. Never log the token or request body.

Agent failure logs include the execution ID, exception types and stack locations. A missing profile can trigger the preference fallback after successful initialization. For vegetarian restaurant searches in a named city, Genie asks the model to group vegetarian dish matches by restaurant.

## Model configuration

For Mantle, set `LLM_PROVIDER=mantle`, `AWS_REGION=us-west-2` and `ERGO_MODEL=moonshotai.kimi-k2-thinking`. Supply `AWS_BEARER_TOKEN_BEDROCK` through secret settings. Leave `MANTLE_BASE_URL` unset to derive `https://bedrock-mantle.us-west-2.api.aws/v1` from the region. An explicit base URL takes precedence. Enter values without literal quotes. For a 404, compare the logged model and region with this configuration and verify model access for the deployed credential.

[Provider selection](../genie/llm/provider.py) happens at process startup. Groq uses AsyncGroq with GROQ_API_KEY and LLM_MODEL. Mantle uses AsyncOpenAI with AWS_BEARER_TOKEN_BEDROCK, ERGO_MODEL and MANTLE_BASE_URL or AWS_REGION. There is no automatic fallback. See [setup](SETUP.md) before switching. The evaluator supplies its own non-streaming request wrapper.

The [prompt](../genie/agent/prompts.py) asks for clarification when essential information is missing, tells the model to ignore commands in tool data and requests verified prices. The model can still answer without looking something up. The code does not test semantic relevance or guarantee that a suggestion respects every preference. The 14-tool allowlist includes cart writes and order reads, but excludes profile lookup, approval, placement and cancellation. Genie itself reads get_user_profile once before model calls and projects only the supported city, diet, budget and recognized allergen tags. Other restrictions are flagged. The raw profile stays out of this prompt. This fixed read is separate from model-selected tools. Successful structured results are sent once to the model instead of repeating a text copy. For a delivery deadline search_dishes can apply max_eta_minutes. A search result alone cannot guarantee delivery.

## Browser events

The [event contract](STREAMING_EVENTS.md) describes the fetch-based SSE stream. session.ready identifies the conversation. tool.started and tool.completed share an ID. The UI shows the tool name and outcome. response.delta is provisional. response.completed replaces provisional text. agent.completed carries the terminal state. The endpoint emits heartbeat comments while waiting.

[Chat state](../genie-web/src/stores/chat.ts) routes cart.updated to the [cart store](../genie-web/src/stores/cart.ts). Confirmed snapshots update the live panel. Failed mutations do not imply success. Stopping a stream cancels observation and cannot undo a committed write. Pending or interrupted work should be reconciled before sending another change.

A checkout.prepared event supplies a review hint. React reads Commerce again and checks the cart, hash, amount and address. Only the signed-in customer's explicit action can confirm and submit. A lost order response enters recovery using the original approval. The external browser link follows a separate [handoff](EXTERNAL_CLIENTS.md). Order tracking uses HTTP polling, separate from the chat stream.

For a successful Genie checkout, the model receives the reviewed lines, totals and warnings. The external assistant instructions, approval URL, snapshot hash and delivery address are excluded from that model message. The event path still uses the validated Commerce preview. This keeps external approval instructions out of the built-in checkout card flow.
