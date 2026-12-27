# Setup and configuration

Use the [Docker quick start](../README.md#docker-quick-start) for a fresh checkout. Run commands from the repository root. The Compose project name is `twiggy`. A second checkout can therefore attach to the first checkout's data. Use a unique project name with `docker compose -p` and free host ports when testing independently. Never seed a shared database.

## Configuration map

Compose interpolates the root `.env` and reads per-service **tracked** `.env.example` files as container defaults. Explicit Compose mappings win. Editing a root variable only affects containers when Compose references it. Host processes use their own dotenv loaders. Never put a secret in a tracked example or a Vite variable.

In the tables, **required** means supply a value, **default** means optional with the indicated fallback, **wired** means required by the process but supplied by Compose. Values also describe the deployment format unless specified otherwise. Only rows marked private are secrets. Generate separate random values per environment.

| Variable | Owner and purpose | Requirement and safe format |
|---|---|---|
| POSTGRES_USER, POSTGRES_DB | Postgres login and database name | Default `twiggy` for each. Use matching identifiers for both drivers |
| POSTGRES_PASSWORD | Postgres login | Required, private. Use 64 random hex characters to avoid URL escaping |
| POSTGRES_PORT | Loopback port | Default 5439. Containers use 5432 |
| DATABASE_URL | Commerce and OAuth connections | Wired, private. Python uses `postgresql+asyncpg://USER:PASSWORD@postgres:5432/DB`, Node uses `postgresql://USER:PASSWORD@postgres:5432/DB`. Use your private DB host in deployment |
| JWT_SECRET_KEY, MCP_SERVICE_SECRET | Commerce and MCP signing and service exchange respectively | Required, private. Two independent 32-byte random secrets shared by the pair |
| OAUTH_INTERNAL_SERVICE_KEY | Commerce and MCP verification requests | Required, private. Exactly 64 hex characters |
| INTERNAL_SERVICE_KEY | OAuth verifier | Wired, private. Same value as OAUTH_INTERNAL_SERVICE_KEY |
| OAUTH_ISSUER | OAuth, Commerce, MCP issuer | Default `http://localhost:8003` in Compose. Use one stable public HTTPS issuer |
| OAUTH_RESOURCE_URL, MCP_RESOURCE_URL | Commerce/MCP resource and OAuth's name for it | First defaults to `http://localhost:8001/mcp`. Second wired from first. Use the exact public HTTPS MCP URL including path |
| CHECKOUT_PUBLIC_BASE_URL | MCP approval links | Default `http://localhost:5173`. HTTPS frontend origin outside loopback, no path or credentials |
| EVAL_ENABLED | Commerce synthetic accounts | Default false. Only set true on an isolated test stack |
| LLM_PROVIDER | Genie client selection | Default `mantle` in code. Root example selects `groq` |
| GROQ_API_KEY, LLM_MODEL | Genie and evaluation | Private key required for Groq. Model defaults to `openai/gpt-oss-120b` |
| AWS_BEARER_TOKEN_BEDROCK, ERGO_MODEL | Genie Mantle authorization and model ID | Required for Mantle. Private provider token and authorized model ID |
| AWS_REGION, MANTLE_BASE_URL | Mantle routing | Supply a region such as `us-west-2` or an HTTPS OpenAI-compatible base ending in `/v1`. Provider also reads REGION as a host fallback |
| EVAL_COMMERCE_URL, EVAL_MCP_URL | Python runner and contract probe | Required for evaluation. Host URLs `http://127.0.0.1:8000` and `http://127.0.0.1:8001/mcp` |

### Service file settings

| Variable | Owner and purpose | Local Docker setting and deployment guidance |
|---|---|---|
| APP_ENV, APP_NAME, DEBUG | Commerce metadata, MCP also reads APP_ENV | Defaults development, Twiggy Genie and false. Keep debug disabled |
| JWT_ALGORITHM, JWT_ISSUER | Commerce and MCP token checks | Wired HS256 and twiggy-auth. Match on both services |
| COMMERCE_TOKEN_AUDIENCE, MCP_TOKEN_AUDIENCE | Commerce and MCP separation | Defaults twiggy-commerce and twiggy-mcp. Browser also checks these names |
| ACCESS_TOKEN_EXPIRE_MINUTES, MCP_ACCESS_TOKEN_EXPIRE_MINUTES, DELEGATED_TOKEN_EXPIRE_SECONDS | Commerce lifetimes | Defaults 1440 minutes, 15 minutes and 120 seconds respectively |
| MCP_SERVER_URL | Genie transport, MCP trusted host, Commerce settings | Wired `http://mcp_server:8001/mcp`. Use a private routable URL |
| COMMERCE_API_URL | MCP, OAuth and Genie upstream | Wired `http://backend:8000`. Host uses port 8000 on loopback |
| AUTH_SERVER_URL | MCP required configuration | Wired `http://backend:8000`. Exchange actually uses the Commerce client |
| OAUTH_ENABLED, OAUTH_SERVER_URL, OAUTH_REQUEST_TIMEOUT | Commerce and MCP introspection | Service files enable OAuth and supply `http://oauth_server:8003`, timeout 5 seconds. Python defaults disabled without configuration |
| MCP_SERVER_NAME, MCP_HOST, MCP_PORT, HTTP_TIMEOUT | MCP identity, bind and client timeout | Defaults Twiggy MCP Server, host loopback (Docker 0.0.0.0), 8001 and 30 seconds |
| GENIE_APP_NAME, GENIE_PORT | Genie metadata | Defaults Genie and 8002. Uvicorn command sets the actual bind port |
| MAX_AGENT_ITERATIONS, LLM_TEMPERATURE, LLM_TIMEOUT | Genie execution | Defaults 10 steps, 0.2 and 60 seconds |
| NODE_ENV, HOST, PORT | OAuth runtime | Docker production, 0.0.0.0, 8003. Use loopback for host development |
| DB_POOL_MAX, DB_IDLE_TIMEOUT_MS, DB_CONNECTION_TIMEOUT_MS | OAuth Postgres pool | Defaults 10 connections, 30000 ms idle, 5000 ms connect |
| COMMERCE_PROXY_TARGET, GENIE_PROXY_TARGET | Vite development proxy | Docker `http://backend:8000` and `http://genie:8002`. Host defaults to 127.0.0.1 on those ports. Production needs equivalent proxy routes |

Commerce also declares DEFAULT_USER_BUDGET (500), HIGH_VALUE_ORDER_THRESHOLD (2000), CONFIRMATION_EXPIRY_SECONDS (300), and ORDER_STATUS_INTERVAL_SECONDS (20). These optional settings do not drive the corresponding profile, checkout or simulator calculations. Commerce uses the optional positive DELIVERY_SPEED_KMPH (25) and ROAD_DISTANCE_FACTOR (1.3) for delivery estimates. Neither is sensitive. Set them in the backend process environment to override the defaults. Compose does not forward these keys from the root file. See [guardrails](GUARDRAILS.md). There is no shared CORS allowlist variable.

## Running individual processes

Use Python 3.14 as in the service images, Node 24, npm, PostgreSQL 17 and a POSIX shell. Install the project's existing requirements in an isolated environment. The deployment images handle this for Compose users.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r backend/requirements.txt -r mcp_server/requirements.txt -r genie/requirements.txt -r evals/requirements.txt
(cd oauth_server && npm ci)
(cd genie-web && npm ci)
docker compose up -d --wait postgres
```

For host Commerce fill the root DATABASE_URL with the asyncpg form above using 127.0.0.1 and the published port. Commerce calls `load_dotenv(override=True)`. Verify the target before any migration. For host OAuth **create a private** `oauth_server/.env` with the Node URL, OAUTH_ISSUER, MCP_RESOURCE_URL, INTERNAL_SERVICE_KEY and COMMERCE_API_URL using host addresses. The container template alone lacks the injected variables. Keep that file out of Git.

```sh
(cd backend && alembic upgrade head && alembic current)
(cd oauth_server && npm run migrate)
# Only for an empty private catalog
(cd backend && python -m scripts.seed_database)
```

Run each line below in a separate terminal with the Python environment active. Stop the corresponding containers first to avoid port conflicts.

```sh
(cd backend && python -m uvicorn main:app --port 8000)
(cd oauth_server && npm run dev)
(cd mcp_server && python -m app.server)
(cd genie && python -m uvicorn main:app --port 8002)
(cd genie-web && npm run dev)
```

## Operation and recovery

```sh
docker compose ps -a
docker compose exec backend alembic current
curl -fsS http://localhost:8000/health
curl -fsS http://localhost:8002/health
curl -fsS http://localhost:8003/health
curl -fsS http://localhost:8001/.well-known/oauth-protected-resource/mcp
docker compose stop
docker compose start
```

The Commerce head is `f37c9927a481`. Both migration jobs should exit zero. A missing CONFIRMED enum at approval time indicates an old database. Back up and run the pending migration. A fresh install uses `docker compose up -d --build` to run both migration jobs. Check private logs locally before sharing any error text.

- If port 5439 is occupied, change POSTGRES_PORT and adjust host DB URLs. Other published ports are fixed in Compose.
- If Genie exits at startup, check that the selected provider has all required settings. A healthy endpoint alone cannot prove model access.
- A 401 from a bare MCP request is expected. For a 421 check the forwarded Host against MCP_SERVER_URL and OAUTH_RESOURCE_URL. Keep host protection enabled.
- `docker compose restart` preserves data but does not reload environment changes. Use `docker compose up -d` to recreate changed containers. Ordinary `docker compose down` retains the named volume. **Adding `-v` deletes it** and can destroy accounts, orders and grants.
