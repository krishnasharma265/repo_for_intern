# Deployment notes

The supplied [Compose file](../docker-compose.yml) starts a local development system. No public deployment is claimed. Host bindings are loopback only. A remote assistant cannot use a URL that resolves to its own localhost.

| Service | Private Compose address | Host default | Public routing requirement |
|---|---|---|---|
| postgres | postgres:5432 | 127.0.0.1:5439 | Keep private |
| backend | backend:8000 | localhost:8000 | Browser proxy under /api/commerce/ |
| oauth_server | oauth_server:8003 | localhost:8003 | Public HTTPS issuer, metadata and authorization endpoints |
| mcp_server | mcp_server:8001 | localhost:8001 | Public HTTPS /mcp and protected resource metadata |
| genie | genie:8002 | localhost:8002 | Browser proxy under /api/genie/ |
| genie-web | genie-web:5173 | localhost:5173 | HTTPS application origin, including /approve/ deep links |

## Build and startup order

```sh
docker compose config -q
docker compose build backend oauth_server mcp_server genie genie-web
docker compose up -d
docker compose ps -a
docker compose exec backend alembic current
```

Postgres must pass pg_isready. commerce-migrate runs Alembic. oauth-migrate then runs the compiled Node SQL migrator. Compose waits for successful job exits, then starts backend, oauth_server, mcp_server, genie and genie-web in dependency order. A missing provider configuration can block Genie and the frontend even when Commerce is healthy. The TCP health probe for MCP does not verify authorization. Test real discovery as well.

The named volume twiggy_docker_data persists PostgreSQL. Back up existing data before migrations. For a fresh empty database only, run `docker compose exec backend python -m scripts.seed_database` after migration. The seeder upserts supplied IDs. Repeating it can overwrite catalog edits. Keep EVAL_ENABLED=false on any shared or public instance.

## Vercel checkout approval links

In the **MCP server** project serving `repo-for-intern-ulv5.vercel.app` (root `mcp_server`), set the Production variable `CHECKOUT_PUBLIC_BASE_URL=https://repo-for-intern-lga5.vercel.app`. Use the frontend origin alone, without quotes or an approval path. Redeploy MCP to load the setting. Commerce, Genie and the web project need no environment changes for this link.

Request a fresh preview after deployment. Verify the hostname before opening the link. Discard links pointing to another site. `preview_checkout` and `order_preview` use `/approve/<snapshot>`. `preview_order` appends `/<approval_ref>`, a review reference distinct from the confirmation ID. Sign-in must return to the same review. Never share a full link in logs.

## Public boundary

- Use the same stable HTTPS OAUTH_ISSUER in Commerce, OAuth and MCP. Set OAUTH_RESOURCE_URL to the exact public endpoint ending in /mcp. Compose maps it to OAuth's MCP_RESOURCE_URL. Set CHECKOUT_PUBLIC_BASE_URL to the public frontend origin. Keep the internal API and token verification URLs private.
- Preserve Host, Authorization, content negotiation, MCP session and protocol headers. Forward the transport methods including GET, POST and DELETE. Route /.well-known/oauth-protected-resource/mcp to MCP and /.well-known/oauth-authorization-server to OAuth. Keep OAuth's /internal/ verification route private.
- Register the actual callback URL. Preserve the browser Origin, secure cookies and HTTPS scheme for the consent flow. Keep DNS rebinding checks enabled. [MCP server setup](../mcp_server/app/server.py) builds allowed hosts from loopback, configured internal and resource URLs. Test the intended client Origin separately.
- The web image runs Vite's development server. For production, serve built static assets with SPA fallback and a same-origin reverse proxy. Strip /api/commerce and /api/genie as the [development proxy](../genie-web/proxy.ts) does. Restrict routes to browser APIs. Never forward internal exchange or evaluator calls through a public catch-all proxy.
- Preserve streaming on /api/genie/chat/stream and /mcp. Disable proxy buffering and set idle timeouts above heartbeat intervals. Test incremental delivery and disconnects. Static-only hosting cannot run the API workers, simulator or long-lived streams.
- The browser relies on same-origin routing. No general configurable application CORS policy was found. If origins differ, review the exact origins, methods and headers before enabling browser access. CORS does not authenticate clients.

## Operations

Keep JWT signing material, OAuth internal keys, MCP exchange secret, database credentials and provider keys in a private runtime secret store. Keep the services non-root. Avoid printing expanded Compose configuration. Restrict access to request logs, traces and database backups.

Changing public origins requires recreating affected containers and reconnecting clients. Recheck both discovery documents, confirm audience alignment and try an authorized read. Test proxy routing, data persistence, token revocation and checkout on a private staging stack first. The simulator runs in Commerce's lifespan and consent transactions include in-process state. Validate worker coordination and routing before adding replicas.
