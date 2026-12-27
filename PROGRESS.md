# External MCP checkout

Both preview names now return a configurable browser approval link. Direct approval produces a five-minute confirmation ID. The external client places the order once. Delegated replay returns 409 while direct browser recovery remains idempotent. See [setup](README.md#external-mcp-checkout).

Docker loopback OAuth with PKCE, Chromium approval and copy, concurrent MCP placement, tracking, cancellation, stale links and account isolation passed with synthetic users. 33 Python tests, 127 targeted frontend tests and 14 Chromium checkout cases passed. Live Mantle returned no usable tool decision. Scripted model decisions through the Docker Genie app verified cart synchronization and the original checkout receipt. Claude and public tunnel verification remain manual.

# Phase 8.4 · Agent reliability and evaluation

**Deployment blocked.** In disposable PostgreSQL, scripted duplicate adds with legacy Ggc produced 40 attempts over 10 iterations. Commerce returned a generic city conflict, MCP dropped the detail and Genie continued after failure. Failed writes also triggered ambiguous refresh notices. With the repair, one unsupported-city rejection ends the turn, invalidates checkout and links to profile correction. No persistent Stop state reproduced. Unknown writes get a read without replay. Failed turns remain unsaved. The iteration cap and explicit approval remain intact.

- 29 Python and 142 targeted frontend tests passed. Loopback SSE with scripted model verified rejection, correction and normal checkout. TypeScript, ESLint, build and whitespace checks passed. Vite retains its chunk warning.
- [Evaluation details](evals/README.md) cover the 21-tool contract, isolated migration and seed, timeout and quota handling. Groq produced 0 automatic passes, 7 failures, 6 manual reviews and 1 provider error in 14 attempts. 26 skipped. Cases 3 and 12 recommended recorded allergens. No orders were placed in the model run. Resolve recommendation safety, complete the evaluation after quota renewal and restore public OAuth DNS before deployment.

# Phase 8.3 · Manual acceptance bug fixes

**Local verification passed. Deployment remains blocked by the public OAuth issuer DNS issue from Phase 8.2.** Added GFM rendering, numbered Genie guidance, Commerce restaurant names, delivery city validation and saved-city reminders. Cart and checkout now explain affected items and provide relevant recovery actions. No schema migration. Restored the documented Genie allowlist after a local full-profile addition failed its security contract test.

- 167 targeted frontend tests and 8 targeted Python tests passed, including isolated PostgreSQL checkout and MCP restrictions. TypeScript, ESLint, production build and whitespace checks passed. Vite warned about the 553.24 kB JS chunk (171.18 kB gzip).
- A configured Groq search returned five numbered Pune dishes with catalog-matched restaurants, prices and ratings. The saved city stayed Mumbai and the stored answer retained its line breaks. Chromium checked a seeded Markdown conversation at 320 and 390 px, profile validation, header synchronization, conflict recovery and an unchecked compatible preview. Four captures are in `genie-web/artifacts/phase-8.3/`.
- Both 72.2 values pass numeric bounds. Geographic matching is unverifiable from this catalog. Allergen labels are exact and missing labels cannot establish safety. See [acceptance notes](docs/FRONTEND_INTEGRATION_GAPS.md#phase-83-acceptance-fixes). Only isolated test data was used.

# Phase 8.2 · Final integration and security verification

**Phase 9.1 deployment BLOCKED by public OAuth discovery.** The configured ngrok resource metadata matched and advertised the configured issuer. The issuer hostname failed DNS twice from this environment. Public authorization and native Claude Desktop, Cursor and Inspector checks remain pending. See [integration evidence](docs/FRONTEND_INTEGRATION_GAPS.md) and [deployment prerequisites](docs/SECURITY.md).

- Migrated and seeded isolated PostgreSQL 18 (120 restaurants, 3,000 dishes), then cloned the initialized database for live services. Commerce, MCP, Genie, OAuth and Vite ran on separate loopback ports. Existing listeners and development data were untouched. All temporary services stopped.
- 27 pytest cases passed after correcting the one failing checkout case and rerunning it. Two nested subtests also passed. 13 standalone probes passed (four OAuth repositories, token persistence, Commerce authentication, five MCP probes and two Genie scripts). The delegated probe used a temporary port adjustment. Reused Phase 6.12.5 frontend results. Targeted Chromium and protocol checks are reported separately.
- Restored the documented Genie cart event. Real Groq tool calls and Commerce data verified discovery, filtering and cart changes. Chromium confirmed live sync, manual quantity, explicit approval, one ₹456 placement, history and delivery. Three separate synthetic accounts produced three distinct simulated orders including response-loss scenarios. No payment or production order.

# Phase 8.1 · Database migration repair

**Clean initialization verified. Ready for Phase 8.2.** This supersedes earlier migration blocker notices. The initial schema created `ck_dish_spice_level`, revision `87bc6c7d3e41` removed it and two empty revisions left it absent. Reproduced the unconditional second drop failure. A later revision cannot run before that failure. Both revisions appear in local `origin/main` history (8313147). Deployment status is unknown. Preserved IDs and made only the second drop conditional in `d8838e4353e1`. Its downgrade now matches the parent. Removed the shadowed simulator function while retaining the effective timestamp logic.

- Fresh PostgreSQL 17.12 Alpine and 18.6 reached the sole head `f37c9927a481` with no pending Alembic changes. Verified 12 Commerce tables plus version tracking, 29 public indexes and 21 checks. The spice check is absent.
- On 18.6, both parent variants (check present or absent), the old `a74e04e68840` state and head converged to matching public schemas with unchanged catalog row digests. Empty-schema downgrade and re-upgrade passed. Repeated seed and OAuth migrations passed. OAuth created six application tables and its migration ledger.
- Six temporary pytest checks passed on each version covering schema, both JSON datasets (120 restaurants, 3,000 dishes), OAuth initialization, Commerce lifespan and health, and simulator equivalence across statuses and timing boundaries. No orders placed. See [setup and compatibility](README.md#database-initialization).
- No known clean initialization blocker remains. Existing deployments were untouched. Live OAuth and MCP verification remains pending for Phase 8.2.

# Phase 6.12.5 · Final UI verification

**Frontend READY WITH LIMITATIONS. Deployment blocked.** The corrected checkout assertion typechecks. All 201 unit tests and 47 existing Chromium cases passed, plus a temporary 1280×568 layout case. Two stream cases passed on rerun after moving a temporary visibility check to session expiry. Typecheck, lint, build, formatting and whitespace checks passed. Five final screenshots reviewed. No product changes required.

JS 501.29 kB (156.25 kB gzip) exceeds Vite’s 500 kB threshold. See [verification notes](genie-web/README.md#phase-6125-verification). Physical devices, screen readers and live services remain unverified. Historical Alembic revisions 87bc6c7d3e41 and d8838e4353e1 both drop `ck_dish_spice_level`, blocking clean deployment.

# Phase 6.12.4 · Commerce UI refinement

Cart controls, checkout approvals and recovery, confirmed receipts, order history and tracking, and profile forms now use the shared theme. Checkout hides the open cart drawer and short dialogs scroll as one region. Commerce data and consent rules are unchanged.

97 targeted unit tests and 21 mocked Chromium cases passed. Six screenshots reviewed in `genie-web/artifacts/phase-6.12.4/`. ESLint and Vite passed. TypeScript flagged a duplicate high-value assertion inside the expired case. Removed it after the single check. Recheck types during 6.12.5 full regression.

# Phase 6.12.3 · Core UI refinement

**Complete. READY WITH LIMITATIONS for 6.12.4, pending approval.** Compact renewal, registration guidance, clearer navigation and mobile Browse, refined Genie chat, responsive tool disclosures and food cards now use the shared theme. The cart notice occupies its own space above the scrolling catalog. Consecutive failures retain distinct errors with one shared retry caution. No service, auth flow, API or store changes.

115 targeted unit tests and 24 distinct Chromium cases passed, including seven repeated checks after the catalog region adjustment. Lint, typecheck and production build passed. Eight ignored captures in `genie-web/artifacts/phase-6.12.3/` used controlled fixtures only. Real keyboards and screen readers remain unverified. Full regression deferred to 6.12.5. See the [updated plan](docs/frontend/refinement/IMPLEMENTATION_PLAN.md).

# Phase 6.12.2 · Global design system and branding

**Complete. READY WITH LIMITATIONS for Phase 6.12.3 Authentication and Reauthentication Refinement, pending approval.** [Shared styles](docs/frontend/refinement/DESIGN_SYSTEM.md) extend the existing Tailwind theme. Orange actions retain dark labels. Form controls, focus, typography, surfaces, badges, loading indicators and native overlays share semantic values. Changes to client components are presentational and accessibility-related. No change to service code, OAuth, authentication flow, stores, request or checkout logic.

**Verification.** Typecheck, lint, 200 Vitest cases, 47 Chromium Playwright cases including three new foundation checks, production build, formatting and diff whitespace passed. Synthetic fixtures and local loopback only. No real orders or database changes. The visual capture pass used 64 separate fixture journeys and a catalog recheck. All 96 Git-ignored images in `genie-web/artifacts/phase-6.12.2/after/` were visually inspected. Compared with 6.12.1, secondary text and the composer edge are stronger, disabled controls are neutral, prompts are flatter and badges share spacing. Short-height consent, receipt clipping, sticky catalog overlap and inline renewal remain [follow-up work](docs/frontend/refinement/IMPLEMENTATION_PLAN.md#foundation-handoff).

**Limits.** Automated checks cover selected rendered color pairs, keyboard paths, reduced motion, forced colors and simulated 200% CSS zoom in Chromium. Physical devices, screen readers, true browser zoom and other engines remain unverified. Live OAuth and Claude were outside this phase.

# Phase 6.12.1 · UI audit and design direction

**Audit complete. Awaiting explicit approval for 6.12.2.** UI refinement resumed after OAuth integration. The [audit](docs/frontend/refinement/UI_AUDIT.md), [direction](docs/frontend/refinement/DESIGN_DIRECTION.md), [design system](docs/frontend/refinement/DESIGN_SYSTEM.md), [component proposals](docs/frontend/refinement/COMPONENT_REFINEMENT.md) and [roadmap](docs/frontend/refinement/IMPLEMENTATION_PLAN.md) document the baseline. No redesign or service changes in this phase.

**OAuth status.** Earlier public discovery, PKCE authorization, token verification, MCP initialization, tool listing and authenticated whoami passed through the configured tunnels. Local Genie JWT and Inspector-style connections passed. Claude’s browser authorization remains manual. The MCP instance and replacement tunnel launched for that verification were subsequently stopped. Public availability depends on current tunnel URLs and running services. See [restart configuration](README.md#claude-mcp-connectivity). OAuth was not retested during this audit.

**Visual evidence.** 90 ignored Chromium PNGs under `genie-web/artifacts/phase-6.12.1/before/` cover all six requested sizes and supplemental stress cases. 200 Vitest tests and 50 initial Playwright capture cases passed. Additional captures and the corrected desktop locator are detailed in the audit. Synthetic browser fixtures only. No development database access or real orders. Prioritize the sticky catalog notice, cropped receipt and renewal actions, and short-height consent visibility. Screen-reader, zoom and real-device checks remain open.

# Phase 6.11 · Order tracking and history

**Complete. READY WITH LIMITATIONS for Phase 6.12 UI Refinement, pending approval.**

Protected history and detail routes now connect checkout receipts and uncertain placement recovery to Commerce. The browser shows persisted items, totals, delivery details and timestamped status changes. Visible active details poll sequentially. Terminal orders stop polling. No cancellation endpoint exists.

Isolated live testing verified the complete simulator cycle, two-account isolation, Groq order reads, lost placement response recovery and interrupted tracking. See [verification](docs/frontend/TESTING.md#phase-611-verification). The historical double constraint drop remains a deployment blocker. No changes to backend services, migrations or existing databases.

# Phase 6.10 · Secure checkout integration

**Complete. READY WITH LIMITATIONS for Phase 6.11 Order Tracking and Order History, pending approval.**

The [checkout UI](genie-web/README.md#secure-checkout) supports manual and Genie-prepared review. The browser obtains a current Commerce preview, requires direct human approval and validates the confirmation before submitting a simulated order. See [state transitions and recovery](docs/frontend/INTEGRATION.md#phase-610-checkout-implementation) and [remaining limitations](docs/FRONTEND_INTEGRATION_GAPS.md#phase-610-checkout-boundaries). No backend, MCP, Genie or migration code changed. No real payment or real order was made.

## Verification

- Typecheck, lint, 173 Vitest tests, 40 Chromium tests, production build, formatting and Git whitespace checks passed. Eight Python tests passed with no skips using the [isolated security procedure](docs/frontend/TESTING.md#phase-610-verification). Total 221. The known historical duplicate spice constraint removal reproduced during fresh migration. Only a new private PostgreSQL 18 database used the documented bootstrap through f37c9927a481.
- Live Groq invoked preview_checkout through MCP. The browser received checkout.prepared and displayed a Commerce-verified review with no order or confirmation submitted before approval. Manual and Genie-driven ₹180 examples persisted as PLACED and reconciled to empty carts. Read-back verified the order details. All live data used disposable synthetic customers and local services.
- Exactly ₹2,000 required no additional consent. ₹2,180 required it and the backend rejected a ₹2,160 approval without it. With both acknowledgments the latter persisted successfully. Confirmation lifetime measured 300 seconds. Previews have no server expiry. A changed cart invalidated the browser review and stale confirmation, leaving zero orders in that test.
- The isolated security suite covered missing, wrong, pending, expired, foreign and stale confirmations, amount and hash mismatches, consent, owner-only detail and status, single consumption and identical concurrent placement responses. Unauthenticated placement returned 401. Deterministic tool calls established the Genie restriction on confirmation and placement.
- With deterministic network loss after a real simulated commit, detail matching recovered the order without repeating either POST. With loss before delivery, the cart was unchanged and another deliberate review reused the same confirmation. Exactly one order persisted. No automatic write retries occurred.
- Inspected seven Git-ignored fixture screenshots in genie-web/artifacts/phase-6.10/ covering manual.png, genie.png, high.png, expired.png, invalidated.png, success.png and mobile.png. Browser coverage included 1440, 900, 390 and 320 pixel widths, focus restoration, approval gating and profile completion.

# Phase 6.9 · Live cart integration

**Complete. READY WITH LIMITATIONS for Phase 6.10 Checkout Integration, pending approval.**

The [live cart](genie-web/README.md#live-cart) connects catalog adds, quantity controls, removal and confirmed clearing with Commerce and the existing Genie stream. [Synchronization](docs/frontend/INTEGRATION.md#phase-69-live-cart) uses one account-scoped snapshot, serialized manual writes, version checks, bounded reconciliation and checkout invalidation. No checkout, orders or discovery event extension were implemented.

## Verification

- Typecheck, lint, 147 Vitest tests, 30 Chromium tests, production build, formatting and Git whitespace checks passed. Seven targeted Python tests passed in test_genie_contracts.py and test_commerce_client.py, including discovery schema forwarding through the existing Genie adapter.
- Reviewed Git-ignored desktop.png, genie.png, catalog.png, quantity.png, conflict.png, empty.png and mobile.png in genie-web/artifacts/phase-6.9/. Controlled Chromium runs exercised widths 1440, 900, 390 and 320, including interruption during a simulated write.
- Isolated PostgreSQL with real Commerce, MCP, Genie, Groq and Vite used two synthetic restaurants, three dishes and disposable accounts. Direct add, increase, decrease and removal produced counts 1, 2, 1 and 0. The live model found the two vegetarian Pune dishes under ₹300 and added Garden Paneer. The panel showed the new item while streaming. A first shared-cart follow-up lacked a tool event. In a fresh live run get_cart read two frontend-added units, then update_cart_item set three. Commerce and the UI agreed on ₹540 at version 8.
- The second restaurant produced a real conflict without replacing the cart. A separate account held River Rice at ₹350 and signing back in restored the original two units at ₹360. Deterministic loss of a real successful POST response produced one POST and two read-only checks before a confirmed clear. No existing database was migrated or seeded.
- [Remaining limitations](docs/FRONTEND_INTEGRATION_GAPS.md#phase-69-verification-and-remaining-gaps) include no external push feed, no guarantee of rollback after interruption and variable model tool selection. Only the approved dish schema and its regression tests changed on the service side.

# Phase 6.8 · Restaurant and dish components

**Complete. READY WITH LIMITATIONS for Phase 6.9 Live Cart Integration, pending approval.**

[Browse food](genie-web/README.md#browse-food) adds authenticated Commerce restaurant and dish search, details and menus with filters, pagination, retry and cancellable reads. It retains chat context. No backend or dependency changes, cart writes from cards, orders, seed scripts or development database changes in this phase.

- All checks passed including typecheck, lint, 127 Vitest tests, 26 Chromium tests, production build, formatting and Git whitespace checks. Browser fixtures exercised streaming, error recovery, keyboard navigation, empty results and overflow at 1440, 900, 390 and 320 pixels. Reviewed restaurants.png, details.png, menu.png, dishes.png, empty.png and mobile.png under genie-web/artifacts/phase-6.8/.
- A separate disposable PostgreSQL stack with Commerce, MCP, Genie and Vite served Test Garden Kitchen. Chromium verified its description, Garden Paneer at ₹180.00 and Test Dal at ₹190.00, dish inspection, icon fallback, empty non-vegetarian results and the inclusive vegetarian ₹180 filter.
- Two live Groq requests and direct replay confirmed [incorrect diet arguments and name searches](docs/FRONTEND_INTEGRATION_GAPS.md#phase-68-discovery-investigation). MCP schema tightening and typed discovery events remain proposals. Browsing is independent of model output. No photos, per-dish availability or structured live recommendation IDs are available.

# Phase 6.7 · Tool execution visualization

**Complete. READY WITH LIMITATIONS for Phase 6.8 Restaurant and Dish Components, pending approval.**

[Tool activity](genie-web/README.md#tool-activity) now appears within each Genie turn. The existing dispatcher records start, completion, failure, interruption and uncertain outcomes by request and tool call ID. The presentation registry covers all 14 Genie-allowed tools and a generic fallback. Keyboard-accessible disclosures show approved summaries and live durations. Matched historical results support status reconstruction across the latest ten turns. No backend contracts, prompts, permissions or database migrations changed.

## Verification

- Typecheck, lint, 112 Vitest tests, 22 Chromium tests, production build, formatting and Git whitespace checks passed. Deterministic fixtures covered cancellation, duplicate and missing events, sensitive payload exclusion, account isolation, renewal, history and deletion. Tool checks included widths 1440, 900, 390 and 320. The five reviewed Git-ignored screenshots under `genie-web/artifacts/phase-6.7/` use controlled streams.
- Live Chromium, Vite, Genie, Groq, MCP and Commerce used a synthetic account and fresh isolated PostgreSQL 18 cluster with one Pune restaurant and two vegetarian dishes. Six turns saved and rendered final text. Nine correlated operations produced seven successes and two failures. Running cards were observed in five turns. The cart addition completed before the observer captured a separate running state. After reload all six turns returned and seven completed cards were observed. The browser probe lost its separate result collector on reload. A read-only check of the isolated stored envelopes verified the totals below.
- Restaurant search returned one match, menu retrieval returned two dishes and a deliberate no-match search returned zero. Cart review showed zero items and a synthetic addition yielded one. No checkout or order occurred. All catalog prompts invoked tools. The Groq-directed vegetarian search made four calls, two failed and two returned zero matches. A second isolated run used a deterministic model request with city Pune, veg_type veg and max_price 300 through the actual Genie and MCP services. It returned both dishes, rendered a running card, saved and restored the completed card. The difference in Groq-directed results remains unresolved.
- Services stopped after verification. No existing development database was used. Generic tool events have no structured catalog results. Phase 6.8 must use validated discovery reads as described in the [integration notes](docs/frontend/INTEGRATION.md#tool-activity). Cart synchronization and checkout remain deferred.

# Phase 6.6 · Conversation management

**Complete. READY for Phase 6.7 Tool Execution Visualization, pending approval.**

The [web application](genie-web/README.md#conversation-management) now lists, opens, continues, renames and deletes owned conversations. The existing chat store coordinates MCP-authenticated Commerce reads and mutations, streaming IDs, per-workspace drafts, cancellation, account reset and stale response rejection. Conversation actions use native dialogs with explicit delete confirmation. Session creation still occurs on first send. No backend contract discrepancies surfaced.

The [integration notes](docs/frontend/INTEGRATION.md) record offset pagination, server title assignment and the ten-turn read limit. Reload requires login and restores saved history for the requested route. No draft or credential is persisted in the browser. History has no per-message IDs for exact interrupted-request reconciliation. The API offers no older message pages or bulk deletion.

## Verification

- Typecheck, lint, 97 Vitest tests, 17 Playwright tests, production build, formatting and Git whitespace checks passed. Chromium exercised desktop, tablet and mobile sessions, history navigation, continuation, drafts, deep links, reload, renewal, same-tab account isolation, rename and confirmed deletion. Deterministic browser screenshots were captured and inspected in `genie-web/artifacts/phase-6.6/{sidebar,history,actions,mobile}.png`. Malformed payloads, stale reads, failed writes and offset pagination used controlled tests.
- Two independent browser runs used fresh isolated PostgreSQL 18 clusters built from SQLAlchemy metadata, real Commerce, MCP, Genie and Vite. One used a deterministic provider and one used live Groq for three turns. Synthetic users registered and logged in through the browser. Two conversations appeared under their generated titles. Reopening and continuing the first, reloading and signing in restored both replies. Rename succeeded. The second account had an empty list and received 404 for both detail and history of the first account’s conversation. The owner signed back in and deleted the active renamed conversation. The app returned to the welcome screen.
- Temporary services stopped. No existing database, migration, backend source, seed data or real order was changed.

# Phase 6.5 · Genie streaming chat

**Complete. READY for Phase 6.6 Conversation Management, pending approval.**

The [web client](genie-web/README.md#streaming-chat) sends MCP-authorized streaming POST requests, validates the 15 [Genie event shapes](docs/STREAMING_EVENTS.md), binds session.ready to the URL and follows one active turn. No backend contract discrepancy surfaced. A bounded incremental SSE parser, idle watchdog and account-scoped Zustand store keep partial replies, final content and save status distinct. Markdown is restricted to safe formatting and HTTPS links. Users can stop, read earlier replies and resume following. Cart changes and checkout invalidation generate notices only. Stop cannot undo operations. No automatic resubmission occurs after cancellation, failure or renewal.

## Verification

- Typecheck, lint, 81 Vitest tests, 13 Chromium tests, production build, format check and Git diff whitespace check passed. Browser fixtures exercised incremental text, multiple turns, navigation during a reply, malformed frames, explicit recovery, scroll control, MCP renewal and overflow at 1440×900 and 390×844. The four reviewed screenshots under `genie-web/artifacts/phase-6.5/` use deterministic responses. The six layout sizes and auth regressions also passed.
- Separately, Chromium used Vite, Commerce, MCP, Genie and the configured live Groq provider on isolated development services. Each run used a synthetic account and fresh PostgreSQL 18 cluster on a private socket with SQLAlchemy metadata. No migrations, existing databases, seeds or order actions. Temporary services were stopped.
- The greeting and configured-city discovery request both returned HTTP 200, used the same server-issued session, streamed 119 and 17 deltas respectively, rendered five observed text changes each and ended with memory.saved and successful agent completion. Neither prompt triggered a search. A follow-up probe lost access to the response body when Chromium released it. A separate explicit Pune search captured the stream via a cloned response, verified four successful search_restaurants calls, 50 deltas, four rendered text changes and saved completion. The isolated catalog was empty. This verifies tool execution and transport, not restaurant relevance. Failure paths and cancellation used controlled streams.
- Only the current conversation is held in memory. Reload requires authentication and historical conversations remain unavailable. Detailed tool UI, live cart synchronization and checkout remain deferred.

# Phase 6.4 · Main application layout

**Complete. READY for Phase 6.5 Streaming Chat, pending approval.**

The protected AppShell shares navigation, profile city or setup link, account controls and a Genie workspace. Desktop has a collapsible sidebar and persistent cart. Tablet uses a rail and drawers. Mobile uses a single column and drawers. Native dialogs support keyboard focus, Escape, background isolation and return focus. Prompt cards fill a local multiline composer. New chat clears it. Sending, persisted conversations, live cart, checkout and orders remain unavailable.

Typecheck, lint, build, formatting and Git whitespace checks passed. Vitest passed 54 tests and Chromium passed 11 including the authentication regressions. Auth and profile responses were intercepted for browser journeys. No live backend retest in this phase. Reviewed all six [local screenshots and regeneration instructions](genie-web/README.md#authenticated-layout). Shorter copy and tighter spacing fixed clipped suggestions at 320 × 568. The reduced-height browser check approximates an open keyboard. Physical device keyboards remain unverified.

# Phase 6.3 · Authentication and user management

**Complete. READY for Phase 6.4 Main Application Layout, pending approval.** [Local setup](genie-web/README.md) and [integration details](docs/frontend/INTEGRATION.md) describe the sign-in requirements. No product layout, chat, cart or order features were implemented.

## Implementation

- Added typed authentication and profile operations, response checks, safe errors and audience-specific authenticated requests. Sign-in requires both login responses, authenticated Commerce identity and MCP-authorized session list verification. Registration returns to login.
- Added a memory-only Zustand store with generation and token identity checks, cancellation and reset hooks. No password persistence or automatic write retries. MCP expiry prompts for the same account password and replaces only that token. Commerce expiry and refresh require full sign-in. Local logout clears account data and return destination, without server revocation.
- Added responsive sign-in, signup and profile forms, protected routes and internal return-path validation. Profile edits send changed fields and group all delivery fields when location changes.

## Verification

From genie-web, `npm run typecheck`, `npm run lint`, `npm run test:run` (52 passed), `npm run test:e2e` (5 passed), `npm run build` and `npm run format:check` passed. `git diff --check` passed. No skipped tests. Tests include invalid credentials, partial login, owner mismatch, stale responses, timers, safe navigation, profile changes and regression coverage. Chromium checked desktop and mobile with mocked auth responses, mocked expiry clocks and isolated HTTP fixtures. Browser tests uncovered a mobile overflow and an overly broad fixture URL pattern, both corrected. A live check caught unwanted navigation to the previous profile after sign-out. The correction passed a regression test and live retest.

The original default upstreams refused connections (502 through Vite). Temporary real Commerce and Genie services returned 200 through Vite on the documented ports. A separate Chromium workflow registered a synthetic customer, signed in with both tokens, verified identity and session access, created and edited a profile, signed out and retrieved the saved budget after signing in again. The final run used dynamically allocated loopback ports after a default port was busy. Fresh isolated PostgreSQL 18 databases used SQLAlchemy metadata only. No existing data, migrations or backend code changed. Temporary services were stopped.

## Limits

Live expiry and live Groq/MCP tool execution were outside these checks. The browser expects default audience names. The login flow requires Commerce conversation tables. Server-side logout and silent token renewal remain unavailable. Development servers must be started separately for manual testing.

## Phase 6.2 · Frontend project initialization

**Foundation complete. Ready for Phase 6.3 authentication with live integration checks pending.** See [frontend setup](genie-web/README.md). No authentication, protected requests, ordering features or SSE parser are active. No backend or database changes were made in this phase.

## Delivered under genie-web

- package.json, package-lock.json, tsconfig.json, vite.config.ts, proxy.ts, playwright.config.ts, eslint.config.js, .env.example, .gitignore, .prettierignore and README.md.
- index.html, public/{twiggy,genie}.svg, src/{main,App}.tsx, src/styles/tokens.css and src/api/http.ts. Seven planned routes and a fallback render a public shell or notices. Feature directories remain empty until needed.
- src/tests/{setup.ts,app.test.tsx,http.test.ts,proxy.test.ts} and e2e/{smoke,proxy}.spec.ts. Existing AGENTS.md preserved.

## Environment and verification

Node 22.23.2, npm 10.9.8. React and React DOM 19.3.1, React Router 7.18.8, Zustand 5.1.1, Lucide React 1.96.0, React Markdown 10.1.0, Tailwind and its Vite plugin 4.3.5. Tooling includes TypeScript 6.0.3, Vite 8.4.6, ESLint 10.17.0, Prettier 3.10.3, Vitest 4.1.12, React Testing Library 16.3.3, jest-dom 6.9.1, jsdom 29.1.1 and Playwright 1.66.1. See the [manifest](genie-web/package.json) for exact development integrations and types.

- npm 10 encountered an internal peer resolver error adding Vitest. Temporary npm 11 via npm exec completed the install. System npm 10 reproduced the lock with `npm ci --prefer-offline` and reported zero vulnerabilities. No global upgrade.
- `npm run typecheck`, `npm run lint`, `npm run test:run` (21 passed), `npm run build` and `npm run format:check` passed. `npm ls --depth=0` verified direct dependencies.
- Sandbox network and loopback restrictions required approved external execution. The cached browser revision was incompatible. After `npx playwright install --only-shell chromium`, `npm run test:e2e` passed both checks and `npx playwright test --grep @smoke` passed independently. Vite started via `npm run dev -- --port 5174`. Chromium verified rendering, background, narrow width and no page errors or initial API requests.
- Isolated HTTP fixtures verified both proxy prefixes, query and slash preservation, bearer header, JSON body, first heartbeat before EOF, and private route denial. Live GET /health probes to loopback ports 8000 and 8002 were refused. Repeat through Vite when Commerce and Genie are running. No live ordering or authentication was attempted.

## Next step

Phase 6.3 requires explicit approval. Implement [authentication](docs/frontend/PLAN.md) using the existing dual-audience contracts. Verify both live proxy paths and preserve the credential and checkout boundaries below.

## Phase 6.1 · Frontend architecture and UI/UX design

**Planning complete. Ready for Phase 6.2 approval.** Only documentation changed during this phase. No frontend initialization, dependency installs, backend changes, database operations or frontend test runs took place.

- [Requirements](docs/frontend/REQUIREMENTS.md) and [UI design](docs/frontend/UI_DESIGN.md) define customer journeys, responsive layouts, contrast and accessibility.
- [Architecture](docs/frontend/ARCHITECTURE.md) and [integration](docs/frontend/INTEGRATION.md) specify seven routes, four stores, dual-token access, 15 stream events, 14 tool labels, cart reconciliation and explicit checkout.
- [Frontend instructions](genie-web/AGENTS.md), [testing](docs/frontend/TESTING.md) and the [plan](docs/frontend/PLAN.md) define acceptance for 6.2 through 6.14.

## Remaining constraints and next step

Use a migrated environment for live ordering. The historical empty-database failure remains. MCP expiry requires sign-in, refresh loses memory credentials and drafts, and history supplies only recent turns. Generic tool events lack catalog results. Use direct Commerce browsing. Delivery tracking is simulated. Verify real model behavior, mobile keyboard use, proxy buffering and deployment separately. See [integration gaps](docs/FRONTEND_INTEGRATION_GAPS.md).

Phase 6.2 selected npm. Production hosting and upstreams remain undecided.

## Phase 6.0.1 · Backend integration stabilization

**READY WITH LIMITATIONS** for frontend development against a migrated environment. No frontend implementation has started.

## What changed

Phase 6.0 documented 32 Commerce and three Genie operations, 20 MCP tools and 15 SSE event names. The original 12 authentication and discovery tests passed but source inspection identified checkout, ETA and tool-name defects. Phase 6.0.1 retains those HTTP and SSE contracts.

- `backend/models/enums.py` and revision `f37c9927a481` distinguish explicit approval from pending requests. Existing pending rows have no authority.
- `backend/services/confirmation_service.py` owns the lock helper formerly defined in `order_service.py`. Expiry is checked after lock waits. The existing order transaction and owner-scoped replay are preserved.
- `backend/models/order.py` exposes the stored estimate through eta_minutes. Tracking uses the same property.
- `genie/agent/{engine,cart,tool_executor,prompts}.py` align discovery, validation and events. All 14 permitted tools match registrations. JSON Schema validation is declared in `backend/requirements.txt`. Six registered tools remain excluded.
- [Browser guidance](docs/SECURITY.md) specifies same-origin proxies, dual login, expiry and local logout. No authentication or CORS change was made.

## Migration and environment

Use [README](README.md) for configuration. Verify the actual database target first, including dotenv precedence. Do not migrate a non-test database without approval. Back up before deployment. For an approved database at `a74e04e68840`, stop writers and run from an activated environment in `backend/`.

```sh
alembic current
alembic upgrade f37c9927a481
alembic current
```

Upgrade adds CONFIRMED to confirmation_status_enum without rewriting existing rows. Restart services after commit. Downgrade with `alembic downgrade a74e04e68840` only after stopping writers and verifying no CONFIRMED rows exist. It rebuilds the enum and casts the column under a table lock. The cast refuses any remaining CONFIRMED value and rolls back. Check stored statuses even for expired approvals. Expiry alone does not update their status. Never discard approvals to force downgrade.

**Resolved in Phase 8.1.** Earlier isolated tests temporarily restored the spice constraint after `bb02b2b019af`. That workaround is obsolete. Use the [database setup instructions](README.md#database-initialization).

## Verification record

- Python 3.14.4, MCP SDK 2.4.1, PostgreSQL 18.6 on a private Unix socket with TCP disabled. The sandbox blocked socket binding and connections. Approved test commands ran outside it. No production or existing development database was touched. The isolated server was stopped and its files retained.
- After the historical test bootstrap, upgrade, downgrade to the previous head and re-upgrade passed. A separate downgrade with CONFIRMED test rows failed as designed. `alembic current` remained at `f37c9927a481`.
- Final command from the repository root was `python -m pytest -p no:cacheprovider -q mcp_server/tests --tb=short --show-capture=no --disable-warnings`. **18 passed, 0 failed, 0 skipped in 12.61 seconds.** A pytest-asyncio fixture scope deprecation warning was emitted.
- `test_auth_flow.py` covers issuance, delegation, invalid claims, scope escalation, pagination and mocked dispatch. `test_genie_contracts.py` checks actual registry schemas, policy denial, invalid arguments, SSE framing, Unicode deltas, save and agent errors, simulated heartbeat timeout and generator closure.
- `test_checkout_integration.py` uses real loopback Commerce, the MCP Streamable HTTP app and the Genie chat router. Groq is replaced by a deterministic model. It exercises two users, both audiences, session ownership, search, menu, all cart operations, streaming cart and preview events, history persistence, consent and extra approval, bad amounts and hashes, pending, expired and stale approvals, foreign access, concurrent replay, a second stale approval, order detail and tracking.
- The database test is opt-in. Use a dedicated migrated `twiggy_test` database, a private socket directory matching `/tmp/twiggy-test.*` and `DATABASE_URL` of the form `postgresql+asyncpg:///twiggy_test?host=/tmp/twiggy-test.UNIQUE`. Set `TWIGGY_TEST_DB=1` and `PYTHON_DOTENV_DISABLED=1` before imports. Supply synthetic signing and service secrets, HS256, loopback Commerce and MCP URLs and a dummy Groq key through the environment. The test writes synthetic records and starts the Commerce simulator. Without the opt-in it skips.
- Live Groq, manual probes, real browser/proxy behavior, the full timed delivery simulation and Compose PostgreSQL 17 were not exercised.
