# Sequential implementation plan

Phase 6.1 ends with these specifications. All commands below are future proposals, executed from `genie-web/` after approval. Assume npm and an npm lockfile unless the project selects another manager during initialization. Paths are relative to `src/` except root configuration, public assets and `e2e/`. File names are expected locations, not existing files.

Each phase depends on acceptance of the preceding one. In every phase run `npm run typecheck`, `npm run test -- --run` and `npm run build`. The table identifies additional checks. Define these scripts and Playwright projects in 6.2. Use named Playwright tags for the listed journeys. A phase closes only when the stated outcome, relevant [test cases](TESTING.md), common checks and phase checks pass, regressions are addressed and evidence is recorded in [progress](../../PROGRESS.md). Document blocked checks explicitly. No completion by file presence alone.

## 6.2 — Project initialization

- **Dependencies and contracts.** Approved plan, Node/npm selection and [proxy mapping](INTEGRATION.md). No live data required.
- **Work and files.** Initialize Vite React strict TypeScript in the existing folder while preserving AGENTS.md. Pin compatible dependencies, configure Tailwind and test environments. Create root package.json, package-lock.json, tsconfig files, vite.config.ts, playwright.config.ts, index.html, main.tsx, App.tsx, styles/tokens.css, tests/setup.ts and e2e/smoke.spec.ts.
- **Exit.** Development shell renders, type checks enforce strict mode, default tests use no live services and both prefix rewrites preserve path/query. No private environment data enters the bundle. Verify `npm ci` before common checks and `npx playwright test --grep @smoke`.

## 6.3 — Authentication

- **Dependencies and contracts.** 6.2, register, both login targets, auth/me and users/me/profile. Read [identity rules](INTEGRATION.md).
- **Work and files.** Build api/http.ts, api/commerce.ts, types/auth.ts, stores/auth.ts, routes/ProtectedRoute.tsx, pages/Login.tsx, Signup.tsx and Profile.tsx. Implement error guards, grouped profile updates, in-memory credentials, expiry, account reset and login return paths.
- **Exit.** A1–A3 forms work. Partial login cannot unlock pages. Test login, refresh and account switch with `npx playwright test --grep @auth`.

## 6.4 — Main application layout

- **Dependencies and contracts.** 6.3, authenticated identity and [design tokens](UI_DESIGN.md). No new endpoints.
- **Work and files.** Create routes/router.tsx, components/layout/{AppShell,Navigation,CartDrawer}.tsx, components/common/{Button,Field,Dialog,Notice,Skeleton}.tsx and pages/Chat.tsx. Add responsive regions, welcome, Browse entry, keyboard and focus handling. Keep unfinished actions unavailable.
- **Exit.** Three panels, tablet rail and mobile overlays reflow without clipping. All seven route destinations resolve or give a clear pending state during development. Verify `npx playwright test --grep @layout`.

## 6.5 — Streaming chat

- **Dependencies and contracts.** 6.4, Genie POST /chat/stream and all [15 events](../STREAMING_EVENTS.md).
- **Work and files.** Create api/genie.ts, api/sse.ts, types/events.ts, hooks/useChatStream.ts, stores/chat.ts and components/chat/{Composer,Transcript,Message}.tsx. Implement guarded parsing, incremental delivery, safe Markdown, session.ready binding, abort, memory warnings and reauthentication.
- **Exit.** C2 works across arbitrary chunks, completion, Stop and uncertain failure. An interrupted write is never automatically repeated. Verify `npx playwright test --grep @stream`.

## 6.6 — Conversation management

- **Dependencies and contracts.** 6.5, Commerce MCP-audience /genie/sessions/ collection, detail and history.
- **Work and files.** Add api/sessions.ts, hooks/useConversations.ts, components/chat/ConversationList.tsx and pages/Chat.tsx route binding. Add pagination, recent history, drafts, rename, delete confirmation, invalid IDs and switching cleanup.
- **Exit.** C1 passes. First send creates exactly one session. Late events cannot change the destination transcript. Verify `npx playwright test --grep @history`.

## 6.7 — Tool execution visualization

- **Dependencies and contracts.** 6.6, tool.started, tool.completed and [Genie allowlist](../MCP_TOOLS.md).
- **Work and files.** Create components/tools/ToolActivity.tsx, config/toolLabels.ts and chat reducer cases. Pair by call ID, show safe progress and interrupt unfinished cards on Stop.
- **Exit.** All 14 names and unknown fallback render safely. No argument or tool payload disclosure. Verify `npx playwright test --grep @tools`.

## 6.8 — Restaurant and dish components

- **Dependencies and contracts.** 6.7, Commerce restaurant, menu, dish search and detail reads.
- **Work and files.** Add api/catalog.ts, hooks/useCatalog.ts, types/catalog.ts and components/restaurants/{Browse,RestaurantCard,Menu,DishCard}.tsx. Implement filters, pagination, dietary data, INR display and accessible add intent. Connect the write in 6.9.
- **Exit.** D1 discovery works without model-generated IDs, stale searches or fabricated records. Verify `npx playwright test --grep @catalog`.

## 6.9 — Live cart

- **Dependencies and contracts.** 6.8, /cart, /cart/items, dish-specific item routes, cart.updated and checkout.invalidated.
- **Work and files.** Create api/cart.ts, stores/cart.ts, hooks/useCartSync.ts and components/cart/{CartPanel,CartLine,QuantityControl}.tsx. Connect Add and serialize mutations. Handle versioning, refresh signals, budget, conflicts and navigation.
- **Exit.** K1 and D1 add pass. Agent and manual changes converge on the server response. Failed increments cannot double-add. Verify `npx playwright test --grep @cart`.

## 6.10 — Checkout

- **Dependencies and contracts.** 6.9 and migration f37c9927a481 for live checks. Use /cart/checkout, /cart/confirm, POST /orders, checkout events and order reads for reconciliation.
- **Work and files.** Add api/checkout.ts, api/orders.ts, stores/checkout.ts, hooks/useCheckout.ts and components/checkout/{CheckoutReview,ExtraApproval,OrderReceipt}.tsx. Implement review generations, consent, submission lock, expiry, uncertain outcomes and receipt.
- **Exit.** K2 passes. No silent approval or automatic retry. One human action submits the exact server total and valid confirmation ID once. Verify `npx playwright test --grep @checkout`.

## 6.11 — Order tracking

- **Dependencies and contracts.** 6.10, GET /orders, detail and status history.
- **Work and files.** Extend api/orders.ts, add pages/{Orders,OrderDetail}.tsx, hooks/useOrderStatus.ts and components/orders/{OrderList,StatusTimeline}.tsx. Connect receipt navigation, paging, simulation labels and polling cancellation.
- **Exit.** O1 works. No overlapping polls, stale account data or timer after terminal status, hidden page or unmount. Verify `npx playwright test --grep @orders`.

## 6.12 — UI refinement

- **Dependencies and contracts.** 6.11, all customer journeys and existing response states. No API changes.
- **Work and files.** Refine styles/tokens.css, common controls, feature states and e2e/accessibility.spec.ts. Audit focus, motion, contrast, narrow widths, zoom, long messages, touch and virtual keyboards.
- **Exit.** [UI criteria](UI_DESIGN.md) pass with keyboard and mobile evidence. Run `npx playwright test --grep @accessibility` and manual screen-reader and device checks.

## 6.13 — End-to-end testing

- **Dependencies and contracts.** 6.12, complete [test matrix](TESTING.md), migrated isolated services and test accounts.
- **Work and files.** Expand tests/fixtures/, e2e/journeys.spec.ts and e2e/live.spec.ts. Cover full food ordering, auth expiry, malicious content, disconnects, ownership, duplicate prevention and recovery. Keep live writes opt-in and environment-guarded.
- **Exit.** Run `npx playwright test --grep-invert @live` and, only on an approved isolated target, `TWIGGY_LIVE_TESTS=1 npx playwright test --grep @live`. Record live versus mocked coverage and resolve critical defects.

## 6.14 — Production preparation

- **Dependencies and contracts.** 6.13, approved hosting target, proxy routing, migration confirmation and HTTPS test environment.
- **Work and files.** Review root vite.config.ts, public assets, environment example with public names only, deployment guide and e2e/deployment.spec.ts. Verify SPA fallback, private upstreams, stream forwarding, cache behavior, build assets, sanitized diagnostics and rollback steps.
- **Exit.** Reproduce a clean build with `npm ci` and common checks. Serve locally via `npm run preview` for static smoke checks. Run `npx playwright test --grep @deployment` against authorized staging with the real reverse proxy. Document residual risks and obtain separate release approval. Production deployment is outside this plan.
