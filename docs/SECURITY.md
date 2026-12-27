# Security boundaries

## Phase 8.2 verification and deployment prerequisites

Local dynamic registration, login, consent, S256 authorization, token issuance, fresh-process token lookup, SDK initialization, 21-tool discovery and authenticated `whoami` passed. Invalid redirect, incorrect verifier, reused code and refresh replay were rejected. Rotation produced a new refresh token. Replay invalidated the grant. Explicit revocation prevented further access and refresh. Invalid host and origin returned 421 and 403. Anonymous MCP returned 401.

Regression and live probes covered invalid and expired credentials, audience and scope isolation, unauthorized exchange, separate carts, foreign order rejection, missing, expired and stale approvals, independent high-value consent, duplicate submission and denied autonomous placement. A disconnected MCP endpoint and injected LLM timeout produced agent errors without tool writes or saved success. Stream disconnect cancellation was tested in-process. See [browser recovery results](FRONTEND_INTEGRATION_GAPS.md).

**Deployment gate.** Public resource metadata responded but the configured issuer did not resolve from the test host. Verify DNS, HTTPS certificates, issuer and resource metadata externally before client consent. The current public routes were not redirected to the disposable stack.

- Supply separate private Commerce and OAuth database URLs, JWT signing key, MCP exchange secret, matching internal service keys and Groq credentials through protected server configuration. Keep credentials out of Vite, request logs and URLs. Check dotenv precedence before starting.
- Start PostgreSQL, apply both migrations, then start Commerce, OAuth, MCP, Genie and the frontend proxy. Verify health and discovery before admitting traffic. Use private reachable origins for internal calls and stable public HTTPS identities for OAuth and MCP.
- Route both discovery paths and the OAuth endpoints to their respective services. Preserve Authorization, Origin and the trusted public Host. Restrict forwarded headers to the trusted proxy, check the configured one-hop OAuth trust setting and keep internal endpoints private. Maintain MCP host and origin validation.
- Use same-origin API routes described below. Keep proxy allowlists, disable stream buffering and caching, forward SSE heartbeats promptly and allow idle time beyond the heartbeat interval. Check cancellation and reconnect through the production proxy. No production proxy or native client was tested.

## Identity and credentials

`backend/routes/auth.py` lowercases email and uses the recommended pwdlib password hasher via `backend/services/auth_service.py`. Login issues one JWT for the selected audience with all default scopes from `backend/core/permissions.py`. Defaults in `backend/core/config.py` are HS256, issuer twiggy-auth, Commerce audience twiggy-commerce for 1,440 minutes and MCP audience twiggy-mcp for 15 minutes. These are configurable. No refresh, revocation or logout handler was found.

- Commerce verifies configured algorithm, issuer, audience, exp, iat, UUID sub, access type and scope string, resolves the user and checks the required permission. Identity comes from the token. Cart/profile queries use the current user, orders and confirmations filter by owner, and history follows an owned order. Foreign orders and sessions return 404.
- Genie extracts the bearer with HTTPBearer. It forwards it to Commerce sessions and the MCP client. `backend/services/genie_auth.py` checks issuer, MCP audience, expiry, access type, UUID and user existence. It does not require iat or scopes. Session operations including message writes are available to the owner. Turn validation cannot establish that a historical assistant or tool message came from Genie.
- `mcp_server/app/auth/token_verifier.py` enforces strict audience and known scopes. SDK resource validation is disabled in `server.py`. Protected tools check individual scopes. Exchange sends the original token with the server-only service secret. Commerce uses constant-time comparison, checks the subject and restricts requests to the intersection of granted and default scopes. Delegated lifetime is capped at 120 seconds by default and never exceeds subject expiry.
- Treat Commerce and MCP as trusted peers. With shared symmetric signing material both services have signing capability. Keep signing and exchange secrets separate, restrict service access and use encrypted transport outside local development. Never ship the Groq key, database URL, service secret or signing key to clients.

## Checkout and untrusted data

External approval links contain the snapshot hash. The preview_order link adds an independent random review reference. It cannot authorize placement and is discarded on approval. The hash binds the user, cart and version, items, amount and delivery details. The browser requires a separate direct login and verifies the current Commerce preview and cart before collecting consent. Only the direct user can POST the approval. Treat the resulting ID as private, share it only with the intended assistant and never put it in a URL. Delegated placement rejects reuse under the user row lock. Direct browser recovery stays idempotent.

[Checkout controls](ARCHITECTURE.md) bind a version, snapshot, amount, expiry and owner. A hash alone grants no authority. Client-supplied consent flags cannot prove a human gesture. Both confirm and place use orders:create. Only submit after explicit review, require the extra step when flagged and invalidate previews on any possible change. MCP exposes place_order to scoped callers even though Genie forbids it.

`genie/agent/prompts.py` asks the model to respect user intent. The executor checks names and discovered JSON schemas. It does not independently establish user intent for clear_cart. Treat stored messages, catalog text, tool output and generated Markdown as untrusted. Escape output, avoid rendering raw HTML and keep tokens out of prompts and logs. Tool results and conversation content can reach Groq and persist in Commerce. Minimize personal data and review retention before deployment. Recorded allergens and dietary filters cannot establish food safety.

## Browser and environment

Neither FastAPI entry point installs CORS middleware. Cross-origin browser calls with Authorization or JSON need an allowed preflight or same-origin routing. Avoid persistent bearer storage where possible, clear both identities on sign-out and reconcile state after expiry. No application-level rate limiter was found in the entry points.

Commerce and Genie call load_dotenv with override enabled. MCP searches from the working directory with override disabled. Check environment precedence and matching audience, issuer and URLs before startup. Keep local dotenv files private. Use [configuration names](../README.md) without copying values into docs or diagnostics.

## Browser integration decision

Use same-origin requests. In development configure Vite to forward `/api/commerce/` to Commerce on loopback port 8000 and `/api/genie/` to Genie on 8002. Strip the corresponding prefix while retaining the leading slash, trailing slash and query string. In production use the same paths through an HTTPS reverse proxy with fixed upstreams. Forward Authorization and Content-Type, disable buffering, transformation and caching for SSE, allow idle time beyond the 15-second heartbeat and propagate disconnects. Keep MCP and token exchange private. No new CORS middleware is needed for this topology. Proxy implementation and browser validation remain pending.

1. Submit the same user-entered email and password to Commerce `POST /auth/login?target=commerce` and `POST /auth/login?target=mcp` as JSON. A single login form can launch both calls. Discard the password immediately. Keep tokens in memory and avoid mixing accounts on partial failure.
2. Use the Commerce bearer for profile, catalog, cart, approval and order operations. Use the MCP bearer for Commerce `/genie/sessions/` and descendants, plus Genie `/chat/` and `/chat/stream`. Never send a bearer to arbitrary origins or in URLs.
3. No endpoint converts Commerce credentials into a new MCP token without the password. Exchange works in the opposite direction and requires a service secret. On MCP expiry prompt for sign-in before resuming chat or history. On Commerce expiry sign in again before commerce actions. A 403 indicates insufficient access. A stream may already have committed a write before an error. Refresh authoritative state and avoid automatic write retries.
4. On logout abort streams and polling, discard both tokens and clear account-specific caches, drafts and session IDs. Local logout does not revoke issued JWTs. They remain valid until expiry.

## Browser checkout approval

Only a reviewed, user-initiated action may confirm and submit a simulated order. Require the server’s extra-consent flag and an independent acknowledgment when set. Keep the original confirmation in the in-memory checkout store closure. Never copy it into view models, URLs, analytics, chat, browser storage or logs. Order details include confirmation_id on the wire. Project a receipt without this field or user_id. Use only matching owner-scoped details for uncertain-order recovery. Clear sensitive state on account reset and abort stale responses. A browser unload warning cannot guarantee persistence or cancellation.

A confirmed request may still expire or become invalid before placement. Commerce revalidates ownership, locks current data, compares the snapshot and checks expiry before consumption. The same owner and confirmation resolve to one order. Never replace an unresolved approval with a newly created one. An explicit same-approval recovery requires an unchanged, revalidated review and renewed human consent before expiry. Genie is allowed to prepare checkout only. No payment credentials or payment status are collected.
