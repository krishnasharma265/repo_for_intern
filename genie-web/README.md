# Twiggy · Genie web

Phase 6.3 adds registration, dual-token sign-in, protected routes, local logout and delivery profile management. The login page renders offline. Authentication requires Commerce and its PostgreSQL schema, including conversation tables. Phase 6.4 adds the authenticated workspace. Phase 6.5 enables live streaming in the current conversation. Phase 6.6 adds conversation history, continuation, rename and deletion.

## Phase 6.12.5 verification

**UI refinement complete. Frontend READY WITH LIMITATIONS.** TypeScript, ESLint, formatting, whitespace and production build checks passed. Vitest passed 201 tests. Chromium passed all 47 existing cases and one extra short-height layout case with mocked services and isolated proxy fixtures. Temporary copies retained the assertions and limited screenshot writes to five files in `artifacts/phase-6.12.5/`.

The responsive checks covered 1440×900, 768×1024, 390×844, 320×568 and 1280×568. Selected checks exercised keyboard focus, dialog dismissal and focus return, accessible names, validation, shared control contrast, reduced motion, touch targets and independent checkout approvals. Physical devices, screen readers, other browser engines and live integrations remain unverified.

Vite emitted JS 501.29 kB (156.25 gzip), CSS 47.14 kB (10.40 gzip) and HTML 0.66 kB (0.38 gzip). The single JS chunk includes React DOM, React Router and the React Markdown parsing and rendering stack. At 1.29 kB above the 500 kB warning threshold, no loading changes were justified.

**Deployment remains blocked** by the [historical Alembic conflict](../docs/FRONTEND_INTEGRATION_GAPS.md). Two revisions drop `ck_dish_spice_level` during a clean upgrade.

## Local development

Use Node.js 22.13+ on the Node 22 line and npm 10+ (verified environment 22.23.2 and 10.9.8). Run from the repository root.

```sh
cd genie-web
npm ci
npm run dev
```

Open http://127.0.0.1:5173. The port is fixed and the server binds to loopback. Stop it with Ctrl+C. Inter uses a local system installation when available, with system sans fallbacks. No font CDN is required.

## Development proxy

Defaults work without an environment file. For overrides copy `.env.example` to `.env.local` here, set HTTP(S) origins without paths or credentials and restart Vite. Keep these settings server-side. Never copy the repository root environment or put keys or user tokens into client configuration.

| Browser prefix   | Server setting          | Default                 |
| ---------------- | ----------------------- | ----------------------- |
| `/api/commerce/` | `COMMERCE_PROXY_TARGET` | `http://127.0.0.1:8000` |
| `/api/genie/`    | `GENIE_PROXY_TARGET`    | `http://127.0.0.1:8002` |

Vite and Vercel map the browser paths `/api/commerce/genie/sessions` and `/api/genie/chat` to `/genie/sessions/` and `/chat/`. The development proxy otherwise removes the service prefix, retains the path, query, bearer header and body, and streams responses with a 75-second upstream inactivity timeout. Only application route families are proxied. Exchange and MCP endpoints stay private. See [backend prerequisites](../README.md) before starting services. Commerce health queries PostgreSQL. Genie health checks the process only. When services are running, check from another terminal with:

```sh
curl -i http://127.0.0.1:5173/api/commerce/health
curl -i http://127.0.0.1:5173/api/genie/health
```

`src/api/http.ts` exposes commerce and genie with service-relative paths and optional token, method, JSON body and signal per call. JSON returns unknown for future endpoint decoders. Empty responses return undefined. Stream gives the unread byte stream. Handle ApiError by kind and status. Treat detail as untrusted, never log it. The chat client parses that stream. Credentials stay in memory and requests are never automatically replayed.

## Sign-in and profile

Open `/signup` to register with name, email and an 8–128 character password. Continue to `/login`. With a development account, open `/profile` and create or edit food preferences, budget and delivery details. The profile sends changed fields only, grouping all four location fields. No identity edits, recovery or deletion controls are provided.

- Initial sign-in obtains Commerce and MCP tokens through two JSON logins. Commerce verifies identity via `/auth/me`. The browser probes `/api/commerce/genie/sessions?limit=1` with the MCP bearer and discards the list. Failed logins, invalid identity and a 401 or 403 from the probe block sign-in. Unavailable history can be retried from the workspace. This client expects the default audience names `twiggy-commerce` and `twiggy-mcp`.
- Zustand keeps the session in memory. Password fields clear on valid submission. A refresh requires sign-in. Current-tab logout clears both tokens, user and profile, invalidates requests and returns to login. Server tokens remain usable until expiry. No token refresh or revocation endpoint exists.
- Token expiration uses exp and server 401 responses. MCP expiry shows Reconnect Genie on the current route. Reenter the password for the fixed email. Only the MCP login is repeated, with a subject check and server verification. Commerce remains available. Commerce expiry ends the session. A 403 does not trigger renewal.
- Use authenticated request helpers in `src/stores/auth.ts` for protected calls. They choose MCP for Genie and Commerce session paths, Commerce for other protected Commerce paths. Future account-specific stores can subscribe to `onAccountReset`. Never put credentials in storage, telemetry, route state or Vite environment settings.

## Authenticated layout

AppShell wraps protected routes with a 64px header, profile city or setup link, account menu and independently scrolling content. Navigation and CartPanel flank the workspace from 1200px. At 768–1199px a compact rail opens full navigation and the cart uses a drawer. Below 768px both panels use Drawer. Native modal dialogs isolate background controls, lock page scrolling, close with Escape and return focus. A skip link leads to the workspace.

Prompt cards populate the draft. Enter sends 1–4000 characters after the user finishes IME composition. Whitespace alone is rejected. Shift+Enter inserts a line break. Stop leaves partial text visible. Use the down arrow to resume following the latest reply after scrolling up.

Run `npx playwright test --grep @layout` here to regenerate Git-ignored `artifacts/phase-6.4/layout-WIDTHxHEIGHT.png` files for 1440x900, 1280x720, 1024x768, 768x1024, 390x844 and 320x568. The six Chromium layouts passed overflow, keyboard, navigation, composer and console checks with synthetic accounts. See [phase results](../PROGRESS.md) for verification limits.

## Streaming chat

Start PostgreSQL with the existing development schema, then run each service from the repository root in a separate terminal with the configured Python environment active. See [configuration](../README.md) for private server settings. Use an isolated account. The agent can execute cart changes.

```sh
docker compose up -d postgres
(cd backend && python -m uvicorn main:app --port 8000)
(cd mcp_server && python -m app.server)
(cd genie && python -m uvicorn main:app --port 8002)
(cd genie-web && npm run dev)
```

- `src/api/genie.ts` calls authenticated.stream with POST /api/genie/chat/stream. Vite forwards /chat/stream to Genie. The MCP bearer authorizes the message. Omit session_id on first send. Bind the UUID in session.ready and replace the route with /chat/:conversationId. Reuse that ID on the next turn.
- `src/api/sse.ts` decodes split UTF-8, LF or CRLF lines, comments and multiline JSON with a 1,048,576 UTF-16 unit frame limit. Incoming bytes including heartbeats reset a 75-second idle watchdog. Unknown named events are ignored. Missing names, malformed known payloads, inconsistent IDs and early EOF interrupt the turn.
- `src/types/events.ts` validates the [15 event payloads](../docs/STREAMING_EVENTS.md). `src/stores/chat.ts` scopes one active request to its account generation, tracks tools by call ID, clears intermediate tool rounds and replaces deltas with final text. The UI exposes per-call activity and cart or checkout notices. Raw event errors, tool results and reasoning stay out of the transcript.
- `response.completed` finishes text. `memory.saved` acknowledges storage. Wait for `agent.completed` to settle the turn and check memory_saved even on success. Stop, navigation and expiry interrupt the reader. Earlier operations may still have taken effect. Verify the cart before repeating any change. There is no automatic resend. Reconnect with the same account to keep the draft. Logout clears the entire chat.
- New chat opens a local workspace without a session ID. Reloading requires login and restores the requested saved conversation. Simulated checkout is available through the cart.

Run `npx playwright test --grep @stream` here to regenerate `artifacts/phase-6.5/{conversation,streaming,completed,mobile}.png` with controlled browser streams. The [live integration record](../PROGRESS.md) covers separate Groq and MCP runs. The regular test suite requires no provider account.

## Conversation management

Open Chat history from the sidebar, compact rail or mobile navigation. Select a title to continue the conversation. Use the adjacent actions button to rename it or confirm permanent deletion. Deleting an active conversation stops its stream and returns to the local workspace after Commerce confirms deletion. Changes already made by tools can still take effect.

- `src/api/sessions.ts` uses the MCP bearer with the Commerce proxy under `/api/commerce/genie/sessions`. It validates metadata, message order and tool-call structure. History renders user and public assistant text alongside sanitized operation summaries. See [the wire contract](../docs/frontend/INTEGRATION.md).
- Load more requests 20 rows at a time by offset. The sidebar groups the server order by local calendar date, deduplicates UUIDs and refreshes on session creation, persistence, rename and deletion. Server titles start as `New Conversation` and usually become the first 80 characters of the first saved prompt. Rename accepts a nonblank title up to 255 characters.
- Reopening retrieves **up to ten recent user turns**. Older messages cannot be requested. Check saved history rereads the server after an interruption. A matching saved reply replaces a matching partial for display. Unmatched local attempts remain marked separately. No stream or write is automatically replayed.
- The conversation slice of the chat store keeps a draft per UUID and a separate draft for New chat. Switching cancels obsolete requests. Same-account MCP renewal retains context. Logout, full account expiry and reload clear memory. Sign in again after reload to reopen a valid `/chat/:conversationId` link. Missing or inaccessible IDs show the same unavailable state.
- Run `npx playwright test --grep @history` to exercise deterministic history flows. Screenshots in `artifacts/phase-6.6/` are Git-ignored. See [progress](../PROGRESS.md) for independent live Groq and ownership verification.

## Tool activity

Phase 6.7 shows a compact disclosure for each operation inside the corresponding Genie reply. Use Enter or Space to inspect an operation and any reported duration. Repeated operations have step numbers. Status text accompanies each icon and the spinner respects reduced motion.

- `src/config/toolLabels.ts` defines the [14 allowed presentations](../docs/frontend/INTEGRATION.md#tool-activity). Unknown names display a generic Genie operation. These labels grant no permissions.
- The chat dispatcher uses `src/stores/tools.ts` to match tool events by call ID within a turn. A successful search may be empty. The stream does not supply discovery results, counts, arguments or error reasons. Cards show only approved summaries.
- Stop preserves confirmed outcomes. Stopped reads show Interrupted. Pending writes, missing outcomes and conflicting results show Outcome unknown. Verify the cart before repeating a change. No automatic replay occurs.
- The latest ten saved turns can include historical cards. The history decoder pairs assistant declarations with tool messages and extracts only explicit result status. Historical timings are unavailable. Raw results and arguments stay out of the transcript and browser storage.

Run `npx playwright test --grep @tools` for desktop, tablet, mobile and history checks. Deterministic screenshots are in `artifacts/phase-6.7/`. See [live verification](../PROGRESS.md) for the isolated Groq and MCP results. Phase 6.8 Restaurant and Dish Components will need validated discovery data from the catalog APIs.

## Commands

| npm run               | Purpose                                                   |
| --------------------- | --------------------------------------------------------- |
| dev                   | Start Vite on loopback                                    |
| typecheck             | Strict TypeScript without output                          |
| lint                  | ESLint with zero warnings allowed                         |
| format / format:check | Apply or verify Prettier formatting                       |
| test / test:run       | Vitest watch in an interactive terminal or a single run   |
| test:e2e              | Chromium smoke, layout and auth and loopback proxy checks |
| build                 | Type-check and produce static assets in dist              |
| preview               | Serve dist locally for inspection without API proxying    |

Run `npx playwright install chromium` if the matching browser is missing. Playwright launches a separate Vite instance on port 5174. Leave this port free. The proxy test uses additional local listeners and synthetic responses. Tests require no backend credentials. Run `npx playwright test --grep @smoke` for the browser check alone.

Run `npx playwright test --grep @auth` for the mocked desktop and mobile authentication journeys. These use intercepted responses and controlled time. A separate isolated Chromium run verified both Vite health paths, dual login and profile persistence against live local services. See [verification details](../PROGRESS.md). No live backend is started by the default test commands.

## Deployment boundary

Serve dist over HTTPS. Configure the production reverse proxy separately with fixed upstreams, private MCP and exchange routes, preserved headers, query and body, no SSE buffering or caching, and idle timeout above the heartbeat interval. Forward disconnects. Return index.html for client navigation only, never for API failures. See [integration specification](../docs/frontend/INTEGRATION.md) and [phase plan](../docs/frontend/PLAN.md).

## Browse food

Phase 6.8 adds a separate Commerce catalog in the chat header. Select Restaurants or Dishes, edit filters and press Search. Use View menu, View details and Load more to browse. Back returns to the previous view. The header utensil button returns directly to chat. Prices retain decimal precision and ratings come from Commerce. Store and soup icons are placeholders. Restaurant availability is the only open status supplied.

The typed client in src/api/catalog.ts validates each page, record and relationship. Browse owns selections and filters. The useCatalog hook scopes each request to a keyed view and aborts obsolete reads. Authentication also cancels requests on account reset. No browser storage or additional store is involved. RestaurantCard, RestaurantGrid, DishCard and DishGrid render verified records. The optional onAdd callback accepts restaurant_id and dish_id for a matching open restaurant. Phase 6.9 connects it to the authenticated cart store. Existing Genie cart actions continue through chat.

See the [integration notes](../docs/frontend/INTEGRATION.md#phase-68-catalog-reads) and [Groq investigation](../docs/FRONTEND_INTEGRATION_GAPS.md#phase-68-discovery-investigation). Run `npm run test:run -- catalog` and `npm run test:e2e -- --grep @catalog` for focused tests. Chromium uses intercepted Commerce responses built from the supplied dataset and a controlled stream. The six screenshots in `artifacts/phase-6.8/` are ignored by Git. Separate live verification used a disposable synthetic catalog as recorded in [progress](../PROGRESS.md).

## Live cart

Use Add from Browse food, a menu or a dish detail. The cart panel and drawer show the latest confirmed Commerce quantities, INR unit prices, lines and subtotal. Increase and decrease set an absolute quantity between 1 and 99. Remove deletes a line. Clear cart asks for confirmation. Switching restaurants requires a separate explicit clear followed by a new add.

The memory-only Zustand store in src/stores/cart.ts receives authenticated reads and writes from src/api/cart.ts and validated events from the active chat dispatcher. Manual edits pause during Genie turns. Refresh cart checks external changes. If a response is interrupted, check the last confirmed snapshot and refresh before repeating the request. See the secure checkout workflow below.

See the [synchronization contract](../docs/frontend/INTEGRATION.md#phase-69-live-cart) and [live verification](../PROGRESS.md). Run `npm run test:run -- cart` and `npm run test:e2e -- --grep @cart` for focused regressions. Browser fixtures capture seven views under `artifacts/phase-6.9/`. The [MCP schema](../docs/MCP_TOOLS.md) uses veg, egg and nonveg for dish and menu filtering.

## Secure checkout

Use **Proceed to Checkout** on a synchronized cart or ask Genie to prepare checkout. The review opens with current Commerce data. Complete the delivery profile if prompted. Check the items, address and final amount. Select the approval checkbox and any required high-value acknowledgment, then choose **Confirm & Place Order**. This creates a simulated order without collecting payment. The receipt includes the order reference, items, delivery information, status, supplied ETA and total.

A preview has no countdown. A confirmed approval currently expires in five minutes. A changed cart or delivery profile requires a new review. For uncertain placement, use **Check order status** before leaving the tab. The app checks recent order details. If still eligible, **Review original approval** permits deliberate recovery with the same confirmation. Never start another purchase to resolve a missing response. Reload and logout clear this recovery context.

See the [integration details](../docs/frontend/INTEGRATION.md#phase-610-checkout-implementation), [verification instructions](../docs/frontend/TESTING.md#phase-610-verification) and [known limits](../docs/FRONTEND_INTEGRATION_GAPS.md#phase-610-checkout-boundaries).

## Phase 6.11 · Orders

Open Orders to browse your newest orders in groups of 20. Track Order opens a receipt with delivery details and a simulator timeline. View Orders also works from an uncertain checkout. Check order status in checkout verifies the original confirmation while that session remains available. An empty page cannot rule out a purchase.

Active details refresh every five seconds after a successful read while visible. Delivery and cancellation end polling. The estimate comes from Commerce and stays fixed. Cancellation and live courier location are unavailable. See [order integration](../docs/frontend/INTEGRATION.md#orders) and [browser checks](../docs/frontend/TESTING.md#phase-611-verification).

## Phase 6.12.2 · Global design system

Use [tokens.css](src/styles/tokens.css) with the existing Tailwind build. See [the implemented palette, typography and component guide](../docs/frontend/refinement/DESIGN_SYSTEM.md) before adding feature styles. Keep layout rules in the feature stylesheets and use shared classes on native elements. Orange actions use dark labels. Keep visible field labels, focus rings and explicit disabled and pending states. Use text with status colors. Keep the current SVGs, Inter/system font stack and Lucide icons local.

Run `npm run test:e2e -- --grep @foundation` for the shared controls, contrast, keyboard, reduced motion and forced-color smoke checks. The full suite also covers native drawers, streamed responses, checkout and account changes. For isolated fixture runs set both `COMMERCE_PROXY_TARGET` and `GENIE_PROXY_TARGET` to an unused HTTP loopback origin. The proxy integration test provisions its own temporary upstreams.

The ignored visual evidence in `artifacts/phase-6.12.2/after/` contains 12 viewport PNGs per size at 1440×900, 1280×720, 1024×768, 768×1024, 390×844, 320×568, 1280×568 and 390×510. The capture pass used temporary copies of the existing Playwright fixtures. Normal test runs do not regenerate this matrix. Compare against `artifacts/phase-6.12.1/before/` using the same state, scroll position and viewport when available. The review filenames use `checkout-review` across sizes. The profile filenames use `auth-profile`.

Phase 6.12.3 Authentication and Reauthentication Refinement is pending approval. Remaining layout and device checks are listed in the [handoff](../docs/frontend/refinement/IMPLEMENTATION_PLAN.md#foundation-handoff).
