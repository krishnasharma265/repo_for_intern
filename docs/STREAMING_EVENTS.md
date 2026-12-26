# Genie streaming

Send `POST /chat/stream` on Genie with `Authorization: Bearer <mcp-token>`, `Content-Type: application/json` and optionally `Accept: text/event-stream`. Example body is `{"message":"Show my cart"}`. Message length is 1–4000. Optional `session_id` is a UUID or null. Missing or null starts a session. Check [HTTP errors](API_CONTRACTS.md) before consuming the body.

`genie/routes/chat.py` returns HTTP 200 `text/event-stream` with `Cache-Control: no-cache, no-transform` and `X-Accel-Buffering: no`. `genie/agent/events.py` adds a UTC ISO timestamp to every JSON object and serializes one event line, one data line and a blank line using LF. The queue holds 100 events. A 15-second idle wait emits a comment. Illustrative frames follow.

```text
event: response.delta
data: {"content":"Your cart","iteration":1,"timestamp":"2026-12-25T06:00:00+00:00"}

: heartbeat

event: tool.completed
data: {"tool_call_id":"call_1","tool_name":"get_cart","success":true,"duration_ms":42.5,"timestamp":"2026-12-25T06:00:16+00:00"}

```

## Event dictionary

Every row also carries `timestamp:string`. IDs are strings, session IDs encode UUIDs, iterations are integers and messages and content are strings. Sources include `genie/agent/engine.py`, `cart.py`, `checkout.py` and `genie/llm/provider.py`.

| Event | Other fields | Meaning |
|---|---|---|
| `session.ready` | session_id | First frame after history access |
| `agent.started` | execution_id | Before MCP setup |
| `agent.thinking` | iteration, message | One-based round |
| `response.delta` | iteration, content | Provider text fragment, possibly intermediate |
| `response.intermediate` | iteration | Round produced tool calls |
| `tool.started` | tool_call_id, tool_name | Before executor checks |
| `checkout.invalidated` | reason="cart_mutation_attempted", source, message | Discard preview before a recognized mutation, even on failure |
| `tool.completed` | tool_call_id, tool_name, success:boolean, duration_ms:number | Metadata only |
| `cart.updated` | source:string, success:boolean, refresh_required:boolean, optional cart and outcome | See below |
| `checkout.prepared` | flattened preview and requires_confirmation=true | Successful preview_checkout extraction |
| `checkout.error` | message | Preview extraction failed after nominal success |
| `response.completed` | content | Full final text or iteration-limit fallback |
| `memory.saved` | session_id | Completed turn persisted |
| `agent.error` | message | Execution, streaming or save error |
| `agent.completed` | session_id, execution_id, status, iterations, memory_saved:boolean, optional failure_kind | Status is completed, failed or iteration_limit |

`genie/schemas/cart.py` mirrors [CartResponse](API_CONTRACTS.md). Successful parsing yields the cart with refresh false. Rejected mutations emit success false, refresh true and outcome rejected. Ambiguous or malformed write results emit outcome uncertain and trigger one get_cart read. A read snapshot does not confirm the write. Tool failure stops the batch with a response.completed explanation and failed agent.completed (failure_kind rejected, auth, transient or uncertain). Failed reads emit no cart update. The read is `get_cart`. Mutations are `add_cart_item`, `update_cart_item`, `remove_cart_item` and `clear_cart`. The preview shape is CheckoutResponse with item IDs removed (dish_id remains), plus requires_confirmation. The loopback test verified checkout.invalidated before the add, cart.updated after success, checkout.prepared after preview_checkout and memory.saved before agent.completed. The model was mocked. No protocol change was required.

## Consumption

Use streaming fetch since native EventSource cannot send this POST and bearer header. Decode UTF-8 incrementally, buffer incomplete frames across reads, split on blank lines, ignore comments and parse each data value as JSON. Save the session ID early. Group deltas by iteration and show intermediate text separately. Replace draft text with the full final answer to avoid repetition. Track tools by call ID. Retrieve authoritative data through Commerce when needed.

Wait for agent completion to decide persistence. An engine failure can emit an error then failed completion. A save failure can emit an error then completed with memory_saved false. An unexpected generator error can end with only an error after earlier events. Treat EOF without completion as uncertain. There are no event IDs, replay, retry frames or dedicated cancellation API. Aborting fetch disconnects the client. Generator cleanup cancels and awaits the worker, with no guarantee of reversing writes. Reconcile cart, orders and history before repeating a request.
