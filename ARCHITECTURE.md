# How Twiggy handles an order

Commerce owns the cart, the price and the decision to accept an order. MCP translates typed tool calls into scoped HTTP requests. Genie is one client of that tool interface. This split keeps a request from a chat model subject to the same checks as a request from a browser.

## Processes and data

```mermaid
flowchart LR
    Browser[Browser] --> Web[React and Vite]
    Web -->|Commerce proxy| API[Commerce API]
    Web -->|Chat proxy| Genie[Genie FastAPI]
    Genie -->|Model requests| Provider[Mantle or Groq]
    Genie -->|History and saved turns| API
    Genie -->|Streamable HTTP| MCP[MCP server]
    Client[External client] -->|Bearer| MCP
    Client -->|Authorization code and PKCE| OAuth[OAuth server]
    OAuth -->|Account login| API
    MCP -->|Exchange and scoped requests| API
    MCP -->|OAuth verification| OAuth
    API -->|OAuth verification| OAuth
    API --> PG[(PostgreSQL)]
    OAuth --> PG
    Worker[Simulator in Commerce lifespan] --> PG
```

The browser uses a same-origin proxy and separate login audiences. Genie calls Commerce directly for conversation storage. Food discovery and cart changes requested in chat go through [MCP](docs/MCP_TOOLS.md), which keeps the tool definitions shared with external clients. Direct catalog and cart controls in React use Commerce. A checkout button does not send the user's consent through the model.

## Persistence

```mermaid
erDiagram
    USERS ||--o| USER_PROFILES : configures
    USERS ||--o| CARTS : owns
    CARTS ||--o{ CART_ITEMS : contains
    RESTAURANTS ||--o{ DISHES : lists
    DISHES ||--o{ CART_ITEMS : references
    CARTS ||--o{ ORDER_CONFIRMATIONS : snapshots
    ORDER_CONFIRMATIONS ||--o| ORDERS : authorizes
    USERS ||--o{ ORDERS : places
    ORDERS ||--|{ ORDER_ITEMS : records
    ORDERS ||--|{ ORDER_STATUS_HISTORY : records
    USERS ||--o{ GENIE_SESSIONS : owns
    GENIE_SESSIONS ||--o{ GENIE_MESSAGES : stores
```

See [SQLAlchemy models](backend/models) and [Alembic revisions](backend/migrations/versions). Dish and restaurant keys come from the dataset. UUIDs identify carts, users, sessions, approvals and orders. Order lines preserve dish names and prices. JSONB stores the approved cart snapshot. OAuth uses its [own SQL migration](oauth_server/src/database/migrations/001_oauth_schema.sql) for clients, grants, codes and tokens in the same Postgres instance.

## External authentication

```mermaid
sequenceDiagram
    participant C as MCP client
    participant O as OAuth
    participant U as Customer browser
    participant M as MCP
    participant A as Commerce
    C->>M: Read protected resource metadata
    C->>O: Discover issuer and register or identify client
    C->>U: Open authorize with resource, state and PKCE challenge
    U->>O: Sign in and approve scopes
    O->>A: Validate Twiggy login
    O-->>U: Redirect with short-lived code and state
    U-->>C: Registered callback
    C->>O: Exchange code with verifier
    O-->>C: Access and refresh tokens
    C->>M: Initialize and call tool with access token
    M->>O: Verify OAuth subject and permissions
    M->>A: Exchange original token for required scope
    A->>O: Verify subject and resource
    A-->>M: Short-lived delegated Commerce JWT
    M->>A: Call scoped endpoint
```

A caller cannot choose a user ID to act as. Commerce resolves the subject and checks ownership. OAuth consent grants access to a set of operations. It never approves a purchase. See [authentication](docs/AUTHENTICATION.md).

## Genie execution

```mermaid
sequenceDiagram
    participant B as Web
    participant G as Genie
    participant A as Commerce
    participant L as Model
    participant M as MCP
    B->>G: POST chat with MCP JWT
    G->>A: Resolve session and recent history
    G->>M: Initialize and discover tools
    G->>M: Read saved profile for food constraints
    G->>G: Select safe preference fields and allowlisted model tools
    loop Up to configured iteration limit
        G->>L: Messages and function schemas
        L-->>G: Text or tool calls
        alt Allowed call with valid arguments
            G->>M: Call tool as current user
            M->>A: Perform scoped operation
            A-->>M: Authoritative result
            M-->>G: Tool result
        else Failure or restricted call
            G->>G: Stop dependent work and explain failure
        end
    end
    opt Completed turn
        G->>A: Save with expected last message ID
    end
    G-->>B: Response and persistence status
```

The loop exits on an answer, terminal failure or step limit. The default is ten iterations. One iteration can contain several calls. The model sees only 14 tools. It cannot use placement or cancellation through the Genie executor. Stored history helps with follow-up requests but does not establish current prices or inventory.

## Streaming and cart state

```mermaid
sequenceDiagram
    participant B as Browser
    participant G as Genie
    participant M as MCP
    participant A as Commerce
    B->>G: POST /chat/stream
    G-->>B: session.ready and agent.started
    G-->>B: tool.started and checkout.invalidated
    G->>M: add_cart_item
    M->>A: POST /cart/items
    A-->>M: Versioned cart or error
    M-->>G: Result
    G-->>B: tool.completed and cart.updated
    opt Uncertain write
        G->>M: get_cart once
        M->>A: GET /cart
        G-->>B: Current snapshot if available
    end
    G-->>B: response.completed
    G-->>B: agent.completed with memory status
```

A failed request may have committed before a connection broke. Repeating an increment could order too much food. Genie reconciles with a read and ends the failed batch. React rejects stale or foreign snapshots, pauses conflicting controls and refreshes when needed. SSE delivers chat events, while order tracking uses polling.

## Preview and human approval

```mermaid
sequenceDiagram
    participant X as External assistant
    participant M as MCP
    participant A as Commerce
    participant B as Signed-in browser
    X->>M: preview_order
    M->>A: POST /cart/preview
    A-->>M: Pending ID, review reference, snapshot and flags
    M-->>X: Pending ID and review URL with separate reference
    X-->>B: Customer opens link
    B->>A: Fetch current preview and cart
    B->>B: Verify snapshot, owner, lines and warnings
    B->>B: Customer checks consent and any extra approval
    B->>A: POST /cart/confirm with review reference and direct JWT
    A->>A: Lock pending row and verify owner, expiry, hash, version, amount and consent
    A-->>B: Confirmation ID and expiry
    B-->>X: Customer confirms the review is complete
```

The pending row stores a separate public reference alongside the snapshot in JSONB. Direct approval removes the reference and preserves the original expiry. The URL never contains the placement ID. Legacy order_preview and preview_checkout use GET /cart/checkout and create no pending row. Their direct approval creates a new confirmed ID. Genie uses an in-app card. Its SSE preview omits item UUIDs. Both interfaces verify a fresh Commerce response. Opening a link cannot create a confirmation. Commerce cannot infer human intent from a model message, so delegated credentials cannot call the approval endpoint.

## Placement and delivery

```mermaid
sequenceDiagram
    participant C as Browser or delegated MCP
    participant A as Commerce
    participant P as PostgreSQL
    participant W as Simulator
    C->>A: POST /orders with confirmation ID
    A->>P: Lock user and check existing order
    alt Previously placed
        A-->>C: Direct recovery or delegated 409
    else First use
        A->>P: Lock cart, approval, profile, restaurant and dishes
        A->>A: Recheck owner, status, expiry, snapshot and amount
        A->>P: Store order, items and initial history
        A->>P: Consume confirmation, clear cart and commit
        A-->>C: Order receipt
    end
    W->>P: Persist due transitions and history
    C->>A: GET order status
    A-->>C: Stored stage, ETA and milestones
```

The [worker](backend/workers/order_simulator.py) checks every five seconds. Elapsed-time thresholds are 10, 25, 60 and 120 seconds for ACCEPTED, PREPARING, OUT_FOR_DELIVERY and DELIVERED after PLACED. Cancellation is available at PLACED or ACCEPTED. This short demonstration schedule is independent of the quoted ETA, which adds the longest preparation time to estimated travel. [Travel time](backend/services/restaurant_service.py) uses great-circle distance rounded to metres, a road factor of 1.3 and 25 km/h by default, rounded up to minutes. Order placement uses the validated delivery snapshot. The optional dish ETA filter uses the same formula and the saved profile.

## Trade-offs and deployment

Row locks serialize writes for one account. This prevents duplicate orders and can delay reads of a busy cart. The five-minute approval limits stale intent. The [guardrails](docs/GUARDRAILS.md) still depend on accurate tags. Restaurant descriptions can contain commands, so Genie tells the model to treat tool output as data. MCP removes merchant descriptions and masks recognizable commands in catalog labels before returning results. Free-text filtering cannot identify every hostile instruction.

Compose places all six long-running services on its project network. App containers use service names. Host tools use published loopback ports. Two one-shot migration jobs precede Commerce. Public use needs separate HTTPS origins for the application, issuer and MCP resource and a proxy that preserves streaming. See [deployment](docs/DEPLOYMENT.md) and [remaining gaps](docs/KNOWN_LIMITATIONS.md).
