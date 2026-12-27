# System architecture

See [current architecture](../ARCHITECTURE.md) for provider selection, OAuth and checkout. The notes below describe the earlier frontend integration.

```mermaid
flowchart LR
  U[API client] -->|Commerce JWT and JSON| C[Commerce]
  U -->|MCP JWT and sessions| C
  U -->|MCP JWT and POST| G[Genie]
  G -->|JSON or SSE| U
  G -->|session HTTP with MCP JWT| C
  G -->|messages and tool schemas| L[Groq]
  G -->|MCP Streamable HTTP| M[MCP server]
  M -->|exchange then scoped HTTP| C
  C -->|async SQLAlchemy| P[(PostgreSQL)]
  W[Commerce simulator] --> P
```

The client represents callers of existing APIs. No browser app is checked in. Docker Compose provisions the database only. See [startup](../README.md) and [token boundaries](SECURITY.md).

## Ownership

`backend/main.py` mounts eight routers. `backend/database/database.py` supplies async sessions. The models under `backend/models/` cover User and UserProfile, Restaurant and Dish, Cart and CartItem, OrderConfirmation, Order and OrderItem, OrderStatusHistory, GenieSession and GenieMessage. `backend/migrations/versions/` contains the initial schema, dish revisions and conversation tables. The seed script reads dataset JSON. Sample intents are separate from the runtime catalog.

Genie and MCP have no independent database. Genie holds execution state in memory. MCP creates the Commerce client in `mcp_server/app/lifespan.py` and resolves the authenticated principal per call.

## One agent turn

1. `genie/routes/chat.py` accepts an MCP bearer, creates a session if necessary and obtains history through `genie/services/conversation_service.py`. Commerce verifies the subject and session owner first.
2. `genie/agent/engine.py` builds system prompt, history and user message. `genie/mcp_client/client.py` initializes an authenticated session. The adapter follows discovery cursors and converts allowlisted input schemas into function definitions.
3. `genie/llm/provider.py` calls AsyncGroq (defaults from `genie/config.py` include `openai/gpt-oss-120b`, temperature 0.2 and 60 seconds). Streaming reconstructs tool calls by index and checks finish reasons. The engine dispatches calls sequentially, appends serialized results and repeats up to 10 iterations by default.
4. `genie/agent/tool_executor.py` checks restrictions, availability and arguments against discovered JSON schemas. MCP checks scope and exchanges the subject token before protected Commerce requests. Errors can return to the model as tool results. See [tool coverage](MCP_TOOLS.md).
5. Only completed turns attempt persistence. Commerce validates turn structure and checks the last message ID under a session lock. Concurrent saves can conflict after cart actions have committed. Memory and commerce writes have separate transactions. See [stream outcomes](STREAMING_EVENTS.md).

## Cart to delivery

`backend/services/cart_service.py` locks the user, gets or creates a cart and computes prices from dishes. A cart holds one restaurant. Changes advance its version and clear spending authorization. Budget overrun is a warning. Availability, city and recorded allergen checks run on add, quantity increase and checkout.

`confirmation_service.py` in the same directory builds a sorted snapshot of items, prices, delivery, user, cart and version. Total equals subtotal. Preview hashes canonical JSON with SHA-256. Explicit approval must match version, hash and amount, with extra approval above INR 2,000. Approval creates a five-minute CONFIRMED row and binds the authorized amount. PENDING rows cannot authorize an order.

Commit of `POST /cart/confirm` precedes order submission. For `POST /orders`, `order_service.py` locks the user and returns any existing order for this owner and confirmation. Otherwise `confirmation_service.py` locks the cart, owned approval, profile, restaurant and dishes in ID order. It rebuilds the snapshot and checks expiry after lock waits. The order service snapshots preferences and items, estimates maximum prep plus 20 minutes, records PLACED history, marks the approval CONSUMED and resets the cart in one transaction. Exceptions roll it back. The Order.eta_minutes property reads estimated_delivery_minutes for both detail and tracking. Concurrent replay was verified against PostgreSQL.

`backend/workers/order_simulator.py` starts with Commerce and polls every five seconds. Target transitions after creation are ACCEPTED at 10 seconds, PREPARING at 25, OUT_FOR_DELIVERY at 60 and DELIVERED at 120. The later of two `update_order_status` definitions takes effect. Status reads return stored ETA and chronological history. Simulation timing differs from ETA. There is no courier feed.
