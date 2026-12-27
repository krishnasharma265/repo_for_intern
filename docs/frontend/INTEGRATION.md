# Browser integration specification

Use [HTTP contracts](../API_CONTRACTS.md) for complete DTOs, statuses and validators, [security](../SECURITY.md) for trust boundaries, [stream events](../STREAMING_EVENTS.md) for frames and [MCP tools](../MCP_TOOLS.md) for discovery. All paths below are backend-relative unless called browser prefixes. Verify changes against mounted routers, schemas and services before implementing.

## Transport

| Browser prefix | Development destination | Authorization |
|---|---|---|
| `/api/commerce/` | `http://127.0.0.1:8000` | Commerce bearer except public registration/login and MCP-authenticated session routes |
| `/api/genie/` | `http://127.0.0.1:8002` | MCP bearer for chat |

Use Vite server-only configurable targets (proposed `COMMERCE_PROXY_TARGET` and `GENIE_PROXY_TARGET`). Strip the service prefix and preserve the query. Map `/api/commerce/genie/sessions?limit=20` to `/genie/sessions/?limit=20` and `/api/genie/chat` to `/chat/`. Other paths, including `/chat/stream`, pass through unchanged after prefix removal. Deny browser exchange and MCP transport routes. Use fixed destinations, never arbitrary forwarded URLs.

Production HTTPS proxy uses the same mapping. Forward Authorization, Accept and Content-Type, stream upstream bytes promptly, disable SSE caching, compression that batches output, transformation and buffering. Set idle timeout comfortably above the 15-second comment interval (proposed 75 seconds), propagate abort and avoid forced short total response deadlines. Preserve HTTP errors instead of serving the SPA fallback on API paths. No CORS change or browser-visible service credentials.

A base fetch utility accepts method, fixed relative path, typed query/body, audience, signal and decoder. Encode path segments and repeat array query keys. Bind audience in endpoint wrappers. Use JSON Content-Type only with bodies. Avoid credentials on public calls and unexpected redirects. Reject absolute URLs. Validate returned data as unknown before committing it, including UUIDs, decimal strings, status variants, nested lists and nullability. No coercion of missing totals to zero. Use finite timeouts for ordinary requests and a separate idle watchdog for streaming.

Normalize cancellation, offline/network, timeout, HTTP and malformed payload errors with status, safe message, field errors and outcome certainty. Map 422 detail arrays by loc without echoing input, support string and structured detail, and fall back safely for plain text. Distinguish 401 audience expiry, 403 denied access, 404 unavailable resource and 409 conflicts. Coalesce simultaneous expiry prompts for the current token generation. Allow bounded retries only for safe reads. Never automatically resubmit chat, mutations, approval or orders.

## Identity

`backend/routes/auth.py` and `backend/schema/auth.py` define these JSON shapes.

1. Public `POST /auth/register` accepts name (2–100), email and password (8–128). A 201 returns id, name and email. Handle 409 and validation failures. Continue to login.
2. One form submits identical `{email, password}` (password 1–128) to `POST /auth/login?target=commerce` and `POST /auth/login?target=mcp`. Both return 200 with `{access_token: string, token_type: "bearer"}`. Use the explicit target. Discard passwords immediately after dispatch and exclude them from stores, diagnostics and retry closures. Discard partial login successes.
3. Verify Commerce identity via `GET /auth/me`. Before publishing the pair, compare both UUID subjects to the account as a local mismatch check and probe the MCP bearer via `GET /api/commerce/genie/sessions?limit=1`. A 401 or 403 blocks sign-in. History availability is handled separately in the workspace. Discard the probe result. The frontend expects the default audience names. Token parsing provides hints only. Servers validate signatures, audiences, ownership and scopes. Use `Authorization: Bearer <token>`. Hide previous account data until identity is resolved.
4. `GET /users/me/profile` returns profile or 404. Create via `POST /users/me/profile` and edit via `PATCH /users/me/profile`. Validate positive decimal budget, diet choices and allergens against the contract. Submit city, address, latitude and longitude together for location edits. Omit unchanged fields and reject null updates. Invalidate checkout after edits.
5. Read exp as a UX hint. Defaults are 24 hours for Commerce and 15 minutes for MCP. No refresh endpoint exists. Never exchange a Commerce token for MCP or retain a password. Pause affected calls, preserve draft and session in memory, and present a password prompt showing the current email. For MCP-only expiry repeat only the MCP login with the current account email. Check the new sub against the active account and require an authorized Commerce session-list response before enabling Genie. Commerce expiry requires a full dual login. Resume safe reads for the same account. Discard any old approval and reconcile uncertain orders before another purchase. Never replay the interrupted turn. On account change purge everything before rendering new data.
6. A 401 before SSE starts can prompt reauthentication. Midstream failures can be generic tool or memory errors. Never treat every agent error as expiry. On logout abort operations, stop timers, clear stores, cached responses, drafts and sensitive form values, and replace navigation with login. Server tokens remain valid until expiry.

**Storage decision.** Memory-only tokens limit lifetime to the tab and require login on reload. Session storage survives reload and local storage persists longer, both expose credentials to origin scripts. Memory also remains vulnerable to active script injection. HttpOnly cookies would require a different server contract. Do not use browser persistence, state snapshots in developer tooling or URL tokens.

## Sessions and chat

Commerce session operations use the MCP bearer. `GET /genie/sessions/` takes limit and offset. `GET /genie/sessions/{session_id}` returns metadata, PATCH takes title and DELETE removes the owned session after confirmation. `GET /genie/sessions/{session_id}/history` returns messages and last_message_id for recent turns. Render only user and assistant content, suppress tool messages and internal tool calls. Never execute actions from history. Genie appends turns itself. Do not write to the messages endpoint from the UI.

The session list defaults to 20 rows (limit 1–100, offset ≥0), sorted by updated_at then id descending. There is no total or cursor. Metadata contains id, title, created_at and updated_at. PATCH accepts title (1–255 characters) and returns updated metadata. DELETE returns HTTP 200 with success true and message "Conversation deleted". Ownership misses and nonexistent IDs both return 404. While the title equals `New Conversation`, saving a turn assigns up to 80 characters from its user message. A manual rename to that exact default can therefore change again on save.

History starts at the earliest of the ten newest user messages and follows ascending message ID. It has no older-page API. The last_message_id cursor is zero for an empty conversation. Individual message IDs and execution IDs are absent. The client can compare visible text when reconciling interrupted replies but cannot prove which request produced a matching answer. Only stored history and confirmed stream events establish saved content.

New chat opens the local workspace and restores any unsent draft for it. Omit session_id on first send so Genie creates it. Avoid also calling `POST /genie/sessions/`, which is available for explicit creation. Bind the session.ready ID immediately. For existing sessions include the UUID. Submit `POST /chat/stream` on Genie with `{message: string, session_id?: string | null}`, message length 1–4000 and Accept text/event-stream. `POST /chat/` is a separate JSON endpoint, never an automatic fallback.

### Event type specification

The following sketch describes the wire format. Phase 6.5 validates it in `genie-web/src/types/events.ts` and maps the event name to type, moving timestamp alongside the validated data for dispatch. CartResponse and CheckoutResponse refer to the Commerce DTOs. The preview omits item id. The event/data pair is the parser's representation of two SSE fields. Only data contains timestamp. See `genie/agent/{events,engine,cart,checkout}.py` and `genie/routes/chat.py`.

```ts
type Session = { session_id: string }
type Message = { message: string }
type Round = { iteration: number }
type Tool = { tool_call_id: string; tool_name: string }
type Preview = Omit<CheckoutResponse, "items"> & {
  items: Array<Omit<CheckoutResponse["items"][number], "id">>
  requires_confirmation: true
}
type Payloads = {
  "session.ready": Session
  "agent.started": { execution_id: string }
  "agent.thinking": Round & Message
  "response.delta": Round & { content: string }
  "response.intermediate": Round
  "tool.started": Tool
  "checkout.invalidated": Message & { reason: "cart_mutation_attempted"; source: string }
  "tool.completed": Tool & { success: boolean; duration_ms: number }
  "cart.updated": { source: string } & (
    | { success: true; refresh_required: false; cart: CartResponse }
    | { success: boolean; refresh_required: true }
  )
  "checkout.prepared": Preview
  "checkout.error": Message
  "response.completed": { content: string }
  "memory.saved": Session
  "agent.error": Message
  "agent.completed": Session & {
    execution_id: string
    status: "completed" | "failed" | "iteration_limit"
    iterations: number
    memory_saved: boolean
  }
}
type GenieEvent = {
  [K in keyof Payloads]: { event: K; data: Payloads[K] & { timestamp: string } }
}[keyof Payloads]
```

### Read and reduce

1. Capture request ID, account generation and session. Allocate one AbortController. Check response.ok, expected MIME type independent of charset and non-null body before reading. Handle JSON preflight failures separately.
2. Use ReadableStream reader and a streaming UTF-8 TextDecoder. Flush on EOF. Carry incomplete characters, lines and frames between reads. Accept LF and CRLF including split separators. Split fields at the first colon and remove one optional leading space. Ignore comment lines such as `: heartbeat`, resetting the idle watchdog. Join repeated data lines with LF. Dispatch only on a blank line. No inference from chunk boundaries.
3. Parse JSON once per frame, validate the known event and payload before mutation. Ignore unknown event names without side effects. Treat malformed known frames, mismatched session/execution IDs and truncated endings as uncertain failures. Release the reader and timers in finally. Use request identity to ignore stale callbacks.
4. Buffer text by iteration. Freeze intermediate drafts as temporary progress when tool calls follow. Replace drafts with response.completed content, including a possible iteration-limit fallback. Use React Markdown with raw HTML disabled, no remote images or executable URLs, limited formatting and safe HTTPS links with opener isolation. Do not build cards or approvals from Markdown.
5. Stop aborts fetch and cancels reading. Server cleanup cancels the worker when possible. A write might already have committed. Treat disconnect before agent.completed as uncertain. Mark unfinished tools locally cancelled or interrupted, clear actionable previews and reload cart, history and relevant orders. No retry IDs, replay or dedicated cancel endpoint exist.

| UI phase | Trigger and transition |
|---|---|
| Idle | Valid Send moves to connecting. |
| Connecting | session.ready binds the ID and moves to streaming. Preflight failure moves to failed. |
| Streaming | Text and progress update the current round. tool.started moves to executing tools. |
| Executing tools | Key by request and tool_call_id. Return to streaming when pending calls settle. Failure of one tool need not end the turn. |
| Awaiting confirmation | A prepared review remains disabled during execution. After completed status and successful reconciliation, allow review. Invalidation or dismissal removes this state. |
| Completed | agent.completed with completed status ends the turn. If memory_saved is false retain visible text as unsaved, warn and reconcile. An actionable preview takes precedence in the UI. |
| Cancelled | User Stop marks the local turn interrupted. Reconcile before another send. |
| Failed | Failed or iteration_limit status, preflight rejection or unexpected EOF. Keep user text, label partial output and offer manual recovery. |

agent.error can precede completed status after a save failure or precede EOF without completion. Keep reading until terminal event or EOF. memory.saved confirms persistence, not order success. A new deliberate send starts a new request after terminal recovery.

### Tool activity

| Canonical name | Running label |
|---|---|
| search_restaurants | Finding restaurants |
| get_restaurant | Viewing restaurant |
| search_dishes | Searching dishes |
| get_dish | Checking dish details |
| get_restaurant_menu | Viewing restaurant menu |
| get_cart | Checking cart |
| add_cart_item | Adding item to cart |
| update_cart_item | Updating cart |
| remove_cart_item | Removing item |
| clear_cart | Clearing cart |
| preview_checkout | Preparing checkout |
| get_orders | Finding orders |
| get_order | Viewing order |
| get_order_status | Checking delivery status |

Show running until tool.completed, then successful or failed from success. Cancelled means observation stopped locally. Unknown names get a generic activity label. Expand only safe duration and already validated public summaries. Never display raw arguments, tool IDs, tool results, prompts or private reasoning. Generic tool events contain no result records or resource IDs. Keep structured catalog cards tied to explicit Browse requests.

The Phase 6.7 dispatcher scopes calls to the current account generation, session and request turn. It records agent.started execution_id and uses the stream client's execution check at agent.completed. Tool events carry no execution or iteration ID. Genie executes multiple calls sequentially after response.intermediate. A start precedes permission and schema checks, so a failed operation may never have reached MCP. A completion includes success and duration_ms. Duplicate matching events are idempotent. A completion without a start can supply an outcome but no start time. Conflicting names or outcomes are uncertain. Live correlation assumes a distinct call ID per operation in the turn.

Stop ends observation. Unfinished reads become interrupted and writes remain uncertain. Agent errors, missing completions and malformed streams leave no running cards at termination. Checkout invalidation precedes an attempted cart change even on failure. The chat store keeps typed cart change and checkout notifications with version hints where available. These do not authorize checkout or replace authoritative reads. No raw preview, address or hash is added to the cards.

History links each assistant tool_calls entry to the tool message with the corresponding tool_call_id. Display order follows declarations. The decoder reads only explicit MCP error flags and executor errors from bounded JSON. Missing evidence yields an unknown outcome. The UI never infers success from the assistant answer. History contains no reliable per-call duration. Live search results are absent from tool events and raw historical results are unsuitable as a catalog source.

## Discovery and cart

Use Commerce `GET /restaurants`, `GET /restaurants/{restaurant_id}`, `GET /restaurants/{restaurant_id}/menu`, `GET /dishes/search` and `GET /dishes/{dish_id}`. Use limit/offset and total. Supply coordinate pairs for radius or distance. Menus can include closed restaurants. Keep profile diet and dish veg_type distinct. Use jain_friendly and recorded allergens only as provided. Do not infer search parameters or resource IDs from tool metadata.

| Commerce operation | Input | Result |
|---|---|---|
| `GET /cart` | On sign-in, focus and reconciliation | CartResponse |
| `POST /cart/items` | dish_id and quantity 1–99, increments | CartResponse |
| `PATCH /cart/items/{dish_id}` | quantity 1–99, absolute | CartResponse |
| `DELETE /cart/items/{dish_id}` | Dish ID, no body | CartResponse |
| `DELETE /cart` | Explicit clear, no body | CartResponse |

Keep one authoritative snapshot. Invalidate checkout and increment the local review generation before manual writes and on checkout.invalidated, mutation tool starts or uncertain writes. Serialize writes, pause manual edits while Genie can mutate, discard superseded reads and replace the snapshot only with matching user and cart and nondecreasing version. For a different cart ID perform an authoritative reload. Even equal versions may have updated prices. Compare preview details on review and refresh after focus or profile changes.

A valid cart.updated with refresh_required false can immediately replace current data subject to those guards. Missing data, failed writes, refresh_required true, conflicting events or interrupted streams require GET reconciliation. Coalesce refreshes after the turn. Failed cart reads may have no cart.updated. For a 409 show the safe reason and preserve existing contents. Never automatically clear a different restaurant or retry an increment. Only show server prices and totals.

## Checkout state machine

```text
Cart → Loading preview → Review → Confirming → Approved → Placing → Receipt
                          ↓           ↓           ↓          ↓
                      Invalidated   Rejected    Expired    Uncertain
```

1. From a synchronized cart call `GET /cart/checkout`. A stream preview can populate the card. Revalidate via HTTP before enabling approval after the turn. Bind the review to account, cart_id, cart_version, snapshot_hash, total_amount, address and review generation. Discard late responses for invalidated reviews. A changed review clears all consent.
2. Render server items, subtotal, total_amount, delivery_address, budget_exceeded and requires_extra_confirmation. An empty cart or missing profile can return 409. Offer the corresponding corrective action. No fees, payment widget or calculated final amount.
3. Obtain explicit unchecked-by-default consent. If requires_extra_confirmation is true, require a second acknowledgment. The current service threshold is strictly above ₹2,000. Follow the server flag. Disable submission during active turns, writes, invalidation or reauthentication.
4. One deliberate “Confirm and place order” action acquires a synchronous submission lock. `POST /cart/confirm` sends only cart_version, snapshot_hash, approved_amount copied exactly from total_amount, confirmed true and extra_confirmation reflecting the additional consent. Never trigger this chain from an event, render effect or model text.
5. Validate ConfirmationResponse status confirmed, matching cart ID, version and total, valid confirmation_id and future expires_at. The service currently grants five minutes from confirmation. Preview has no expiry field. Before proceeding recheck account, review generation and expiry. Never reuse stale approval. The server makes the final expiry decision.
6. Continue that same human action with `POST /orders` and only `{confirmation_id}`. Validate returned confirmation_id and user_id. Show a receipt, clear approval and invalidate cart and order reads. A consumed confirmation can return its existing order for the owner. No custom idempotency header is supported.
7. On rejection, stale version, changed hash, expired approval or missing confirmation, disable the old review. Refresh state and require new review and consent. If the confirmation response was lost, no order request should follow. If placement outcome is unknown, hold further purchases, inspect history and fetch details to compare confirmation_id (summaries omit it). Offer explicit same-ID replay only within a still valid approval window. Never create another approval automatically. If expired or the ID was lost on reload, inspect orders before proceeding. Do not claim failure solely because a response was lost.

## Orders

`GET /orders` supports status, limit and offset. `GET /orders/{order_id}` supplies line items and delivery details. Fetch `GET /orders/{order_id}/status` immediately, then schedule one new read five seconds after each completed read while visible and active. Display returned history chronologically, current status and stored eta_minutes as an estimate. PLACED, ACCEPTED, PREPARING and OUT_FOR_DELIVERY are active. Stop at DELIVERED or CANCELLED. Label the simulator. No cancellation action exists.

Cancel pending requests and timers on route change, unmount, logout or hidden document. On visibility return refresh once if active. Keep the latest status labeled stale during connection failures. Back off reads to 10, 20 then 30 seconds, offer manual retry and stop on 401, 403, 404 or unknown status until resolved. Never synthesize milestones from a timer.

## Phase 6.8 catalog reads

Browse food opens an independent Commerce view within the chat workspace. Chat stays mounted. Tool events and history trigger no searches. See the [replay and correlation proposal](../FRONTEND_INTEGRATION_GAPS.md#phase-68-discovery-investigation).

The client uses the authenticated Commerce bearer under /api/commerce. GET /restaurants and GET /restaurants/{id} require restaurants:read. GET /restaurants/{id}/menu, GET /dishes/search and GET /dishes/{id} require menus:read. See [exact filter types and constraints](../API_CONTRACTS.md). Detail reads verify IDs and menus verify ownership. Search responses include restaurants or dishes, total, offset and limit. Pages default to 20 with a maximum of 100. Browse requests 12, advances by server limit and merges by stable ID in server order. Changing filters starts at offset zero. HTTP 401 follows existing session handling, while permission, missing record, validation, network and malformed response failures use safe retry copy.

Restaurant search covers names and descriptions, city, cuisine and open status. Order by rating or price band. The API also supports minimum rating, price band and paired coordinates for distance and radius. Dish search uses name, city, veg_type and positive inclusive max_price. Sort by rating, ascending or descending price or prep time. The client also supports restaurant_id, cuisine, jain_friendly, repeated exclude_allergens, minimum price and rating, maximum prep time and is_open. Unset and blank parameters are omitted, strings trimmed, false and zero preserved. Global dish search defaults to open restaurants. Menu requests scope by path and Commerce clears the open filter.

Restaurant metadata includes coordinates, description, cuisine, city, hours, rating, price band, open state and optional distance. Dishes supply their restaurant ID, name, decimal INR price, rating, diet, Jain flag, listed allergens and preparation minutes. Neither the supplied dataset nor the DTOs provide image URLs. The dataset includes spice_level but DishResponse omits it. Per-dish availability, descriptions and menu categories are unavailable. A closed restaurant remains inspectable. Allergen lists do not guarantee safety.

## Phase 6.9 live cart

The five operations in the cart table use the Commerce bearer. GET /cart with cart:read can initialize an empty version-1 cart. POST /cart/items takes dish_id and an optional quantity defaulting to one. PATCH /cart/items/{dish_id} sets quantity. DELETE on that path removes the line, while DELETE /cart clears all lines. Writes require cart:write. Every successful operation returns the full CartResponse. Empty bodies are invalid. An empty cart has no restaurant, zero items and a zero subtotal. Quantity and resulting per-dish count must be 1–99.

Cart and item IDs are UUIDs. Dish IDs identify write targets. The client checks user_id, restaurant_id, item IDs, counts, name, decimal unit_price and total_price, subtotal, authorized_budget, budget_exceeded and positive version. The view formats decimal strings without deriving charges. Commerce checks availability, delivery city and recorded allergens on adds and increases. A missing item returns 404, a validation failure 422 and a restaurant or dietary conflict 409. The UI maps known reasons to safe copy and retains the last confirmed cart.

The app shell loads once per account, refreshes on window focus, profile save and drawer opening, and offers manual refresh. Account reset aborts outstanding work and clears state and timers. MCP renewal preserves the Commerce cart. Each write captures a sequence and account generation. Reads use an abort controller as request identity. A newer event supersedes an in-flight read. Reject older versions for the same cart, verify unexpected IDs by GET and allow equal-version GET repricing. Repeated identical stream snapshots have no effect.

The chat dispatcher forwards the existing stream to the cart store. A valid cart.updated from get_cart or any of the four cart writes can update the panel before the reply ends. No text or tool status supplies quantities. A refresh hint, inconsistent snapshot or missing write outcome triggers a read. Overlapping hints coalesce into one active read and at most one queued read. Direct edits serialize and pause during Genie execution. Pending manual writes block starting a Genie turn.

Stop, conversation departure during a turn, lost responses and execution failure can leave changes in flight. Keep the previous snapshot, mark uncertainty, read immediately and schedule a final check after 1.5 seconds. A failed read offers retry. No write is replayed. Later external changes need another read. The reviewGeneration counter invalidates future checkout state before direct edits, at mutation tool starts, on invalidation or preview failure, on uncertainty and on snapshot changes. Phase 6.10 adds the explicit review flow described below.

## Phase 6.10 checkout implementation

The checkout store lives for one authenticated account. Manual entry uses Proceed to Checkout on a synchronized nonempty cart. The existing stream dispatcher accepts a matching checkout.prepared as a review hint. The completed active turn can open the review after Commerce revalidation. It cannot supply consent. checkout.error, checkout.invalidated, profile edits, MCP expiry and changes to the cart review generation revoke pre-placement approval. Profile completion returns to a fresh preview. Acknowledgments start unchecked each time.

| Operation | Scope | Contract |
|---|---|---|
| GET /cart/checkout | checkout:prepare | Snapshot hash, cart ID and version, restaurant ID, current lines, address, subtotal, total_amount, budget and extra-consent flags. No expiry timestamp. |
| POST /cart/confirm | orders:create | Send cart_version, snapshot_hash, exact approved_amount, confirmed and extra_confirmation. Check confirmed status, matching cart and total, UUID and expires_at. |
| POST /orders | orders:create | Body contains only confirmation_id. Validate owner, confirmation, restaurant, delivery address, lines and total against the approved review. |
| GET /orders and GET /orders/{order_id} | orders:read | Inspect the latest 20 summaries, then retrieve matching restaurant and amount candidates. Require an exact confirmation match in detail. |

The confirmation service currently issues a 300-second window from confirmation. Only server timestamps drive advisory countdowns. A preview has no independent TTL. An expired confirmation requires fresh review. Totals strictly above ₹2,000 require a second action according to the server flag. The API supplies no fee, tax, discount or payment breakdown. The delivery city comes from the current profile during review. Commerce binds delivery coordinates and address into its snapshot.

Normal states are idle, loading, review, confirming, confirmed, placing and success. Failed, invalidated and expired reviews discard consent. Checking and unknown states protect unresolved placements. Only the explicit approval control starts writes. Manual cart writes and new Genie turns are locked during submission. Confirmation alone can change authorized_budget to the subtotal. A GET showing only that authorization change preserves the original recovery context. A successful receipt survives cart clearing and triggers an authoritative cart read.

An ambiguous placement initiates reads only. If no match is visible, keep the unresolved order in memory and block new confirmations. Check order status repeats reads. During the approval window the user can choose Review original approval if the cart remains unchanged. Commerce must return an identical snapshot. All required checkboxes and an explicit Retry original placement are required again. This path reuses exactly the same confirmation and cannot issue a second confirmation. A failed recovery, invalidation or expiry leaves read-only checks. A missing confirmation response never starts placement. Placement never retries automatically. No payment is collected.

## Phase 6.11 order contracts and lifecycle

The same-origin Commerce proxy uses the signed-in customer's Commerce token with `orders:read`. Missing or insufficient authorization returns 401 or 403. Unknown and foreign IDs share a 404. Invalid UUIDs and malformed query parameters can return 422.

| Commerce GET | Verified response and UI use |
| --- | --- |
| `/orders` | Optional status, limit 1–100 (default 20), offset ≥0. Returns orders, total, limit and offset. Summaries include id, restaurant_id, status, total_amount and created_at, newest creation first with descending ID tie-break. |
| `/orders/{order_id}` | Check owner and requested ID before projecting the receipt. Display stored dish names, quantities, unit prices, subtotals, total and delivery address and city. Keep decimal strings. Exclude user_id and confirmation_id from the view. |
| `/orders/{order_id}/status` | Verify order_id and status. History includes status, nullable message and created_at ordered by creation then ID ascending. Show only server timestamps. Expected steps have no invented times. |

Account and route changes discard local state and abort outstanding work. History loads on demand, deduplicates IDs and resolves current restaurant names from the catalog with an ID fallback. The list has no historical restaurant name or item summary. Refresh from the first page to pick up new orders. Details read status once even for a terminal order. The polling rules above apply to active details. Reject regressing or inconsistent snapshots. Manual refresh can recover after an invalid response.

Commerce stores the longest preparation time plus 20 minutes at placement. Only active orders with a positive estimate display it. There is no countdown. The simulator checks every five seconds, locking up to 100 eligible rows with SKIP LOCKED. From PLACED, elapsed thresholds are 10 seconds for ACCEPTED, 25 for PREPARING, 60 for OUT_FOR_DELIVERY and 120 for DELIVERED. A delayed worker can record several transitions together. Reads never advance status. CANCELLED is terminal and outside the simulator sequence.

Track Order and View Orders follow successful placement. History also remains accessible during unresolved checkout. Only exact confirmation correlation in the latest 20 summaries and candidate details can resolve recovery automatically. Returning to checkout allows another read. Reload, logout or Commerce expiry discards that context. MCP expiry alone leaves Commerce reads available. Genie retains get_orders, get_order and get_order_status. Assistant text cannot confirm placement or change tracking.
