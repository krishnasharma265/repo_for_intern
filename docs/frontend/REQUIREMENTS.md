# Genie web requirements

Twiggy helps a signed-in customer find food through Genie or direct browsing, check a shared cart, approve exact delivery details and follow a simulated order. This is the Phase 6.1 specification. The [plan](PLAN.md) defines delivery gates. [Integration](INTEGRATION.md) defines wire behavior.

## Customer journeys and acceptance

| ID | Customer outcome | Observable requirements |
|---|---|---|
| A1 | Create an account and sign in | Validate name, email and password. Handle duplicate email and invalid credentials. Registration leads to login. Activate protected pages only after both audience logins and identity resolution succeed. |
| A2 | Stay in control of a session | Explain expiry, preserve the active conversation and draft during same-account reauthentication, cancel safely and allow local sign-out everywhere. A different user must never see old data. |
| A3 | Set preferences and delivery | Show account name and email separately from the editable profile. Support creation and editing of diet, allergens, budget, city, address and coordinates. Missing profile allows discovery and prompts completion before checkout. |
| C1 | Return to a conversation | Start fresh, page the session list, select, rename and explicitly confirm deletion. Display the latest ten user turns available from history. Make limited history clear. Never fabricate older messages or show raw tool records. |
| C2 | Ask Genie | Suggested prompts fill an editable composer. Send one nonblank message at a time, show incremental text and accessible tool progress, support Stop, distinguish incomplete output from unsaved memory and offer a deliberate retry after review. Render safe Markdown. |
| D1 | Find food without a model round trip | Offer Browse in chat. Search restaurants or dishes, page results, inspect menus and add by dish ID. Use actual prices, ratings, cuisine, availability, recorded diet, Jain and allergen information where returned. Do not claim allergy safety or infer images, stock or delivery fees. |
| K1 | Manage one shared cart | Show quantities, restaurant when resolved, unit and line totals, subtotal and budget warning. Add, set quantity, remove and confirm clearing. Reflect Genie changes across conversations. Keep the existing restaurant on conflict until the user explicitly clears the cart. |
| K2 | Review and authorize | Show current items, address, subtotal, total and budget warning. Require explicit approval and an additional deliberate action when flagged. Invalidate stale reviews, prevent overlapping submissions and handle expired or uncertain approval. No chat message can authorize an order. |
| O1 | Know what was placed | Show success only after a validated order response. Link to detail, refresh cart, list paginated orders and display server ETA, simulated milestones and terminal status. Recover uncertain submissions through history and explicit same-ID replay where valid. |

## Quality requirements

- Support a 320 CSS pixel viewport through wide desktops, keyboard and touch, visible focus, zoom, reduced motion and screen reader status updates. [Design](UI_DESIGN.md) specifies contrast and layout tests.
- Show loading, empty, recoverable error and stale states distinctly. Preserve useful content during background updates. Keep failed actions near their controls. Never present an unconfirmed write as successful.
- Render streaming text incrementally without waiting for EOF. Batch frequent deltas per animation frame, flush before completion, and keep focus and scroll stable. Page long lists and stop inactive polling. Avoid duplicate requests on React remount.
- Keep secrets, history and addresses out of persistent browser storage and diagnostics. Enforce ownership through backend checks. Treat all generated content and saved data as untrusted.
- Use Indian rupee formatting and local date/time display with explicit timestamps for history. Preserve canonical decimal and UUID values. Show unknown status safely and refresh on demand.
- Target current desktop Chromium, Firefox and WebKit plus narrow touch layouts. Verify actual mobile keyboard behavior before release. No offline queue or background ordering.

## Scope limits

No payment collection, cancellation control, live courier map, transcript export, token refresh endpoint or automatic stream replay is assumed. Deployment requires an upgraded Commerce database. See [known gaps](../FRONTEND_INTEGRATION_GAPS.md) and [test criteria](TESTING.md).
