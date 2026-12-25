# Frontend architecture

A client-rendered application lives in `genie-web/` alongside the three existing services. The browser talks only to [two same-origin HTTP clients](INTEGRATION.md). Commerce remains authoritative for identity, history, catalog, cart, approvals and orders. Genie owns a running turn. The browser owns views and transient interaction state.

## Technology choices

| Dependency | Responsibility |
|---|---|
| React | Component composition, lifecycle cleanup, local form and disclosure state |
| TypeScript strict | Checked props, discriminated events, guarded API boundaries and exhaustive transitions |
| Vite | Local server, development proxy and static production build |
| Tailwind CSS | Shared semantic tokens, responsive layout and interaction states |
| React Router | Public and protected pages, parameters, navigation and return paths |
| Zustand | Four in-memory stores with narrow selectors, no persistence middleware |
| Fetch API | JSON requests, ReadableStream and AbortController without a second HTTP library |
| Lucide React | Consistent line icons with accessible names on their controls |
| React Markdown | Restricted assistant text formatting without HTML execution |
| Vitest | Unit tests, fake clocks and controlled promise ordering |
| React Testing Library | User-visible component behavior and semantic queries |
| Playwright | Browser journeys, layout, proxy and interruption checks |

No additional backend, cache framework, animation library or general component kit is planned. Package versions and lockfile are selected during initialization.

## Routes

| Path | Access | Entry and recovery |
|---|---|---|
| `/login` | Public | Single sign-in. Active users return to a validated internal destination or home. |
| `/signup` | Public | Registration success leads to login, no password carryover. Active users go home. |
| `/` | Protected | Fresh draft, suggestions and Browse. Create a session on first send. |
| `/chat/:conversationId` | Protected, MCP for history | Validate UUID, load history and bind composer. Invalid ID or 404 shows “Conversation unavailable” and New chat. |
| `/orders` | Protected, Commerce | Page summaries. Empty list links home. |
| `/orders/:orderId` | Protected, Commerce | Validate UUID, load details then poll status. Invalid ID or 404 links back to orders. |
| `/profile` | Protected, Commerce | Load account and preferences. A missing profile opens creation. |

Unknown paths show a recovery page. Initial unauthenticated deep links go to login. Preserve only a recognized local route in navigation state, never an arbitrary redirect URL. Hard refresh loses memory tokens and drafts. After login, refetch the destination with server ownership checks. Configure production history fallback for non-API page requests only.

MCP expiry pauses chat and session actions. Commerce pages remain usable with valid Commerce credentials. Commerce expiry locks protected data behind reauthentication. Keep the destination and in-memory draft during same-account renewal. A different account starts at home. On session switches, warn before stopping a running turn, abort its reader and fetch the destination. Replacing home with the session.ready URL belongs to the current request and must not abort or reload that turn.

## Proposed tree and ownership

```text
genie-web/
  public/                  static public assets only
  src/
    api/                   HTTP, Commerce, Genie, parsing and wire guards
    components/
      common/              Button, Field, Dialog, Notice, Skeleton
      layout/              AppShell, Navigation, responsive panels
      chat/                Welcome, Transcript, Message, Composer
      tools/               ToolActivity and safe label map
      restaurants/         Browse, RestaurantCard, Menu, DishCard
      cart/                CartPanel, CartLine, QuantityControl
      checkout/            CheckoutReview, ExtraApproval, OrderReceipt
      orders/              OrderList, OrderDetail, StatusTimeline
    hooks/                 request orchestration, stream, polling, focus
    stores/                auth, chat, cart, checkout
    pages/                 login, signup, chat, profile, orders, order detail
    routes/                router, signed-in guard and fallback
    types/                 wire shapes and UI discriminated unions
    utils/                 pure formatting, IDs, time and error mapping
    config/                public path constants and UI defaults
    styles/                tokens, typography and global focus rules
    tests/                 fixtures, render helpers and integration suites
    App.tsx                providers and routing composition
    main.tsx               browser mount and global styles
  e2e/                     Playwright journeys and browser fixtures
```

Pages compose features. Features call hooks and select store slices. Hooks coordinate stores and client functions. Clients receive credentials through a scoped request context and import only shared types, configuration and pure helpers. Store reducers have no DOM or network calls. No client imports a component or directly mutates a store. Cross-store actions such as logout and preview invalidation belong to orchestration hooks. Common components consume props and emit user intent. Keep feature-specific copy and HTTP errors out of shared primitives.

Use PascalCase for components and types, use-prefixed camelCase hooks, camelCase functions and named exports. Preserve wire names at the boundary. Use discriminated unions instead of incompatible loading booleans. Keep DTOs separate from display records carrying local IDs and delivery status.

## State and concurrency

| Store | Owns | Update rule |
|---|---|---|
| Auth | Account, profile, both tokens, expiry hints, auth phase and account generation | Publish token pair atomically. Invalidate the generation before clearing state. |
| Chat | Session pages, active ID, visible messages, per-session drafts, request ID, turn phase, iteration buffers, tools and persistence errors | Scope stream events to active request and session. Append text within an iteration. Replace final text once. |
| Cart | Latest server snapshot including version, synchronization status, write lock, error and read generation | One shared cart per account. Reject old versions and out-of-date reads. |
| Checkout | Active preview, review generation, consent flags, approval ID and expiry, submission state, uncertain outcome and receipt | One review across views. Only the reviewed snapshot can advance. Clear on invalidation, success or account change. |

Leave form controls, focus, panel visibility and disclosures local. Catalog results and order pages belong to route or feature hooks keyed by account, query or order ID. Do not duplicate server data in a global order store. Controllers, timers and readers live in hooks with cleanup. A shell-level turn controller survives the session.ready route replacement.

Every request captures an account generation and resource request ID. Abort superseded reads and ignore late results, including stale 401s from replaced credentials. Serialize cart writes and disable conflicting writes during streaming or submission. Refetch on focus after possible cross-tab changes. Two tabs can still race, so server snapshot checks decide. Never share bearer tokens between tabs. Cancel all readers, requests and timers on logout before clearing all stores and page caches.
