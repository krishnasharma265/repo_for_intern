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
### External MCP checkout

Set `CHECKOUT_PUBLIC_BASE_URL=http://localhost:5173` in the root environment for a browser on the Docker host. For remote users configure the public HTTPS **frontend origin** without a path. Serve SPA deep links such as `/approve/<hash>` and proxy `/api/commerce/` and `/api/genie/` to their respective services. Keep the existing OAuth issuer and MCP resource settings separate. After changing only this variable run `docker compose up -d --no-deps mcp_server`.

Connect with `mcp:tools` and `mcp:ordering`. Ask for `order_preview` or `preview_checkout` and open the returned Twiggy approval URL. Sign in as the cart owner, review the exact details, check each applicable consent and click **Confirm Order**. Copy the five-minute confirmation ID back to your trusted assistant and request `place_order` once. If the cart changes, request another preview. Check order history after an uncertain result. Genie continues to use its own checkout card.

### Database initialization

Use a fresh target with no existing Compose volume or service sharing its name. Compose starts PostgreSQL 17 Alpine with persistent storage. Check the target before running migrations. Commerce loads the root `.env` with override enabled, so a shell export alone may not redirect it. Set all required backend settings, including the OAuth URLs.

Configure `oauth_server/.env` separately. Use the same database with a `postgresql://` URL for Node and `postgresql+asyncpg://` for Commerce. Configure `OAUTH_ISSUER`, `MCP_RESOURCE_URL`, `COMMERCE_API_URL` and the 64-hex-character `INTERNAL_SERVICE_KEY`. Clear conflicting shell overrides first. With Python and OAuth dependencies installed, run from the repository root.

```sh
docker compose up -d --wait postgres
(cd backend && alembic upgrade head && alembic current && alembic heads)
(cd oauth_server && npm run migrate)
```

Commerce current and its only head should both be `f37c9927a481`. OAuth tracks SQL files independently in `oauth.schema_migrations`. Repeating the command skips applied files.

Optionally load the sample catalog on a disposable database. The seeder upserts by ID and can overwrite matching records. An empty catalog receives 120 restaurants and 3,000 dishes.

```sh
(cd backend && python -m scripts.seed_database)
```

**Existing databases.** Check `alembic current` and back up before upgrading. Revision `87bc6c7d3e41` already drops `ck_dish_spice_level`. The later `d8838e4353e1` now drops it only if present. Its downgrade leaves the parent without that check. Revision IDs are unchanged. Retry a rolled-back upgrade with the corrected code. Databases already past that revision skip it. No manual constraint recreation or stamping is needed. Downgrading past `87bc6c7d3e41` restores the old 1–5 rule and can fail with zero-spice rows.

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
