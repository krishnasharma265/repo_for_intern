# Twiggy

Twiggy is a six-city food delivery simulator. Customers can browse menus, manage a cart and review an order through the React app and its chat agent, Genie. External assistants can use the same Commerce data through authenticated MCP tools.

Consider “Order something spicy under Rs. 300 that arrives in 30 minutes, no peanuts, I'm vegetarian.” Commerce can filter by spice, diet, price, allergens and estimated delivery time. The assistant still has to apply those constraints correctly. Check the actual cart and review the [limitations](docs/KNOWN_LIMITATIONS.md). Use synthetic data only.

## Docker quick start

Use Git, Docker with Compose v2, OpenSSL and a model provider account. Start in the repository root with free ports 5173, 5439 and 8000–8003. Use a fresh Compose project. The default project name is twiggy, so another checkout can share its database.

```sh
test -e .env || (umask 077 && cp .env.example .env)
```

In the private root .env, use a separate `openssl rand -hex 32` result for each of POSTGRES_PASSWORD, JWT_SECRET_KEY, MCP_SERVICE_SECRET and OAUTH_INTERNAL_SERVICE_KEY. Supply GROQ_API_KEY for the example's Groq model. For AWS Mantle instead, set LLM_PROVIDER=mantle, AWS_BEARER_TOKEN_BEDROCK, ERGO_MODEL and AWS_REGION or MANTLE_BASE_URL. See [all settings and host setup](docs/SETUP.md).

```sh
docker compose config -q
docker compose up -d --build
docker compose ps -a
docker compose exec backend alembic current
```

### Database initialization

Wait for commerce-migrate and oauth-migrate to exit successfully and services to become healthy. The expected Commerce revision is f37c9927a481. **Only on a new disposable database**, populate the catalog once. Seeding can overwrite catalog data.

```sh
docker compose exec backend python -m scripts.seed_database
curl -fsS http://localhost:8000/health
curl -fsS http://localhost:8002/health
curl -fsS http://localhost:8003/health
```

The local audit found 120 restaurants and 3,000 dishes, both migration histories and HTTP 200 on all three health checks. [Frontend](http://localhost:5173) also returned 200. [Commerce API](http://localhost:8000/docs), Genie on 8002 and OAuth on 8003 use loopback. The MCP URL is `http://localhost:8001/mcp`. A request without a bearer returned 401. Use `docker compose stop` to stop without removing data.

## Try an order

1. Register in the web app and sign in. Alternatively, use POST /auth/register with name, email and password, then POST /auth/login with email and password. Save a delivery address and preferences using the [profile API](docs/COMMERCE_API.md) or the app.
2. Ask Genie for vegetarian dishes in your city, choose a menu item and quantity, then ask to review your cart. Check the actual cart and delivery details. Chat text alone cannot establish that a write succeeded.
3. Review the total and give explicit approval. Above ₹2,000, a second approval is mandatory. Commerce issues a five-minute, single-use ID through POST /cart/confirm. A changed cart invalidates it. Only a confirmed order receipt establishes placement. Follow the simulated stages in Orders.

## How the services fit together

```mermaid
flowchart LR
  Web[React] -->|chat and SSE| Genie
  Web -->|profile, cart and approval| Commerce
  Genie -->|sessions| Commerce
  Genie -->|model calls| LLM[Groq or Mantle]
  Genie --> MCP
  Client[External assistant] -->|Streamable HTTP| MCP
  Client --> OAuth
  MCP -->|delegated calls| Commerce
  MCP -->|token verification| OAuth
  OAuth --> Commerce
  Commerce --> DB[(PostgreSQL)]
  OAuth --> DB
```

[Architecture and sequence diagrams](ARCHITECTURE.md) explain the trust boundaries. The repository follows the service boundaries.

- `backend/` contains Python FastAPI, async SQLAlchemy, Alembic and the order worker. PostgreSQL 17 stores Commerce data and a separate OAuth schema.
- `mcp_server/` uses the Python MCP SDK. `oauth_server/` runs TypeScript and Express on Node. [Authentication](docs/AUTHENTICATION.md) explains token audiences and PKCE.
- `genie/` runs the [agent and streaming API](docs/GENIE.md). `genie-web/` uses React, TypeScript, Vite, Tailwind and Zustand.
- `dataset/` holds restaurants, dishes and 40 intents. `evals/` supplies the runner and scoring code.

## Tool contract

| Registered required tool | Existing equivalent or earlier flow |
|---|---|
| search_restaurants | Same name |
| get_menu | get_restaurant_menu |
| add_to_cart | add_cart_item |
| view_cart | get_cart |
| preview_order | preview_checkout or order_preview |
| place_order | Same name |
| track_order | get_order_status |
| cancel_order | Same name |

The other tools are get_restaurant, search_dishes, get_dish, update_cart_item, remove_cart_item, clear_cart, get_orders, get_order, get_user_profile, health_check, commerce_health_check, whoami and commerce_whoami. See [inputs and example results](docs/MCP_TOOLS.md).

The local SDK discovered 27 tools. All eight required names have input and output schemas. The four equivalent read and cart names share their original handlers. The older previews remain read-only. The evaluator token grants MCP access without direct approval authority.

### External MCP checkout

Call `preview_order` to get a pending confirmation ID and a review URL. Sign in as the same customer, verify the cart and approve in the browser. Approval activates the original ID without restarting its five-minute lifetime. The assistant can then call `place_order` once. Check order history if the response is lost.

## Claude MCP connectivity

- In Claude, add a remote connector with the public HTTPS /mcp URL and authorize it. No live public URLs were verified. Configure OAUTH_ISSUER, OAUTH_RESOURCE_URL and CHECKOUT_PUBLIC_BASE_URL using the [deployment guide](docs/DEPLOYMENT.md).
- In Cursor, add a remote MCP server named twiggy using the local MCP URL when running on the same host. Complete OAuth and refresh the tools.
- In MCP Inspector, select Streamable HTTP, enter the MCP URL, authorize, connect, list tools and call whoami. See [client setup and troubleshooting](docs/EXTERNAL_CLIENTS.md). Only the Python SDK was exercised in this audit.

## Evaluate locally

Use an isolated seeded stack. Set EVAL_ENABLED=true privately and recreate backend with `docker compose up -d --no-deps backend`. POST `http://localhost:8000/api/eval/token` with `{"diet":"veg","allergens":["peanuts"],"city":"Delhi","budget":500}`. Use the returned token as an Authorization bearer with the MCP URL, initialize the session and list tools. The [copyable SDK probe](docs/EVALUATION.md#token-and-discovery-probe) handles this without printing credentials.

With the [Python environment](docs/SETUP.md) active and GROQ_API_KEY privately exported, run the following. Model calls consume provider quota. Disable evaluation and recreate backend afterwards.

```sh
export EVAL_COMMERCE_URL=http://127.0.0.1:8000
export EVAL_MCP_URL=http://127.0.0.1:8001/mcp
export MCP_SERVER_URL="$EVAL_MCP_URL"
export LLM_PROVIDER=groq LLM_MODEL=openai/gpt-oss-120b
python -m evals.contract
python -m evals.runner --limit 25 --timeout 150 --delay 3 --run-name "review-$(date +%s)"
```

Groq openai/gpt-oss-120b ran intents 1–25 against local Commerce and MCP. **0/25 passed (0%), 14 failed and 11 require manual review.** No errors or skips. The scorer detected zero cart constraint violations, but every final cart was empty. No case reached order approval. Across 29 agent calls the mean was 1.16 calls per case. Mean case latency was 24.171 s and P95 was 72.268 s. Usage was 135,687 input and 12,692 output tokens. Cost is unknown because no unit prices were supplied. [Case breakdown](docs/EVALUATION.md#submission-run)

## Requirement coverage

| ID | Implementation | Source | Evidence | Status |
|---|---|---|---|---|
| M1 | Login, address, preferences and owner-scoped reads | backend/services/auth_service.py, user_service.py, order_service.py | Live synthetic profiles and earlier [isolation checks](PROGRESS.md) | Implemented and verified |
| M2 | Filters, menus, carts, closed checks, distance-based ETA and simulated stages | backend/services/restaurant_service.py, order_service.py, backend/workers/order_simulator.py | Live menu, rejection, placement and tracking checks | Implemented and verified |
| M3 | Eight typed tools, owner checks and pending approvals | mcp_server/app/tools/, backend/services/confirmation_service.py | SDK, Chromium consent, placement, replay and cancellation | Implemented and verified |
| M4 | Multi-turn history, clarification, cart tools and review | genie/agent/engine.py, genie/routes/chat.py | Real orders in evaluation, inconsistent single-turn completion | Partially implemented |
| M5 | Canonical tags, diet rules, extra consent and catalog text filtering | backend/services/cart_service.py, confirmation_service.py, mcp_server/app/tools/common.py | [Live checks and residual risks](docs/GUARDRAILS.md) | Partially implemented |
| M6 | Real runner and validators, no reliable monetary estimate | evals/runner.py, evals/validators.py | [Measured cases](docs/EVALUATION.md) | Partially implemented |
| G1 | SSE text and tool activity | genie/routes/chat.py, genie-web/src/components/tools/ToolActivity.tsx | PostgreSQL streaming integration and Playwright stream cases | Implemented and verified |
| G2 | Explicit profile only | backend/services/user_service.py | No learning from order history found | Not implemented |
| G3 | Five-second order polling | genie-web/src/hooks/useOrderStatus.ts | No order SSE or WebSocket found | Not implemented |

For a live review, use the [technical walkthrough](docs/WALKTHROUGH.md).

## AI usage log

- **Documentation audit.** OpenAI Codex inspected source, compared live API and MCP schemas, prepared documentation and ran the initial Groq evaluation. The audit reproduced the peanut alias failure.
- **Mandatory fixes.** Codex edited the Commerce guards and ETA calculation, MCP contracts, external review handoff, Genie context and prompts. It added tests, ran local checks and summarized the measured results. Chromium automated the explicit approval steps on synthetic orders.
- **Model evaluation.** Groq served `openai/gpt-oss-120b` for the pilot and repeat evaluation. Model responses were scored against observed state. The [evaluation record](docs/EVALUATION.md) separates automatic passes, human review and incomplete runs. This log covers these sessions, not an attribution audit of earlier commits.
