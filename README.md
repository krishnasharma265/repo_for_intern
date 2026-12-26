# Twiggy

Twiggy combines a food delivery API with a conversational ordering agent. Commerce exposes catalog search, profiles, carts, checkout preview, conversation storage and simulated order tracking. Genie supports JSON and streaming chat. The checkout workflow passed loopback integration tests with a mocked model. See [migration prerequisites](PROGRESS.md) before starting. The web application is pending.

## Repository map

| Directory | Contents |
|---|---|
| `backend/` | FastAPI, async SQLAlchemy, asyncpg, Pydantic v2, PyJWT, Alembic migrations and an in-process simulator |
| `mcp_server/` | Python MCP SDK server, HTTPX Commerce client, delegated authorization and tests |
| `genie/` | FastAPI chat, Groq client, agent loop, MCP client and manual probes |
| `dataset/` | [Catalog and sample intents](dataset/README.md) in JSON and CSV |
| `docs/` | [Architecture](docs/ARCHITECTURE.md), [HTTP contracts](docs/API_CONTRACTS.md), [events](docs/STREAMING_EVENTS.md), [tools](docs/MCP_TOOLS.md), [security](docs/SECURITY.md) and [integration gaps](docs/FRONTEND_INTEGRATION_GAPS.md) |

See [phase status](PROGRESS.md) for verification boundaries.

## Local development

Use Python with venv and pip (the inspected environment uses 3.14.4), Docker Compose v2 or a development PostgreSQL instance, and Groq access for live chat. From the repository root, create an isolated environment if needed.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt -r mcp_server/requirements.txt
```

Genie shares these dependencies. The MCP requirements specify SDK 2.x. There is no lockfile or independent Genie requirements file. The commands describe local setup and have not been tested from a clean install.

Configure a private root `.env` before importing applications. The root example is empty. Check `backend/core/config.py`, `mcp_server/app/config.py` and `genie/config.py` for defaults and precedence.

- Compose uses `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` and optional `POSTGRES_PORT` (default 5435 on loopback). Set `DATABASE_URL` to a matching `postgresql+asyncpg` URL.
- Commerce and MCP need matching `JWT_SECRET_KEY` and `MCP_SERVICE_SECRET`. Use distinct secrets for those purposes. Specify `JWT_ALGORITHM` (Commerce defaults to HS256) and align issuer and audiences.
- Set `COMMERCE_API_URL` to `http://127.0.0.1:8000` and `MCP_SERVER_URL` to `http://127.0.0.1:8001/mcp` for local development. Genie requires `GROQ_API_KEY`. Check `LLM_MODEL` against the provider account.
- Compose starts only PostgreSQL 17 Alpine with a persistent volume. Start Postgres and wait for health. The upgrade command below assumes a development database already at a74e04e68840. **Fresh installs encounter a historical double constraint drop.** Follow [the tested bootstrap notes](PROGRESS.md) first. Optionally load the sample catalog into a disposable development database. The seed script writes catalog records.

```sh
docker compose up -d postgres
docker compose ps
(cd backend && alembic upgrade head)
(cd backend && python -m scripts.seed_database)
```

Run each process from the root in a separate activated terminal. The Commerce lifespan advances existing orders automatically, so use a development database.

```sh
(cd backend && python -m uvicorn main:app --port 8000)
(cd mcp_server && python -m app.server)
(cd genie && python -m uvicorn main:app --port 8002)
```

Both FastAPI services expose `/docs` and `/openapi.json`. Commerce `GET /health` queries the database. Genie `GET /health` reports process health only. Run the mocked suite with `(cd mcp_server && python -m pytest -q tests/test_auth_flow.py)`. The other probes require separate review before live use.

### Claude MCP connectivity

Keep the ngrok tunnel pointed at port 8001 and the Cloudflare tunnel at port 8003. Set the exact public Cloudflare HTTPS issuer, including the trailing slash, as `OAUTH_ISSUER` in both the root `.env` and `oauth_server/.env`. Set the public ngrok HTTPS URL ending in `/mcp` as root `OAUTH_RESOURCE_URL` and OAuth server `MCP_RESOURCE_URL`. Keep root `MCP_SERVER_URL` on loopback for Genie and `OAUTH_SERVER_URL` on loopback for internal verification. The internal service keys must match.

Start OAuth with `(cd oauth_server && npm run dev)` alongside the services above. After tunnel URLs change, update both files and restart OAuth, Commerce and MCP. Existing shell variables take precedence for MCP and OAuth. Run `(cd mcp_server && python -m tests.test_oauth_discovery)` in the activated environment to check public discovery and rejection of invalid credentials. Connect Claude to the public MCP resource URL and authorize again if the issuer or resource changed.
