# HTTP contracts

These tables combine runtime `app.openapi()` output with handler and service inspection. The current local OpenAPI schema includes 36 Commerce operations. The tables focus on customer-facing operations and the three Genie operations. A declared success shape describes the contract. The [integration record](../PROGRESS.md) identifies operations tested with PostgreSQL.

**Checkout requires revision `f37c9927a481`.** Read `GET /cart/checkout`, display the returned lines, delivery address and exact total, then collect explicit consent. Send cart_version, snapshot_hash, approved_amount (the exact total), confirmed=true and extra_confirmation when required to `POST /cart/confirm`. Submit its confirmation_id to `POST /orders` before expiry. The direct Commerce owner can recover the original order with the same ID. Delegated clients receive 409 on reuse, including concurrent replay. Check order history after uncertain placement. A different approval for a previously ordered cart fails version validation. On 409 review the current cart again. The order detail and status contracts both expose eta_minutes.

Commerce cancellation is covered in [the current route list](COMMERCE_API.md). No refresh, logout, payment, full transcript pagination or push tracking routes were found. See [browser authentication](SECURITY.md).

## Reading the tables

- For Commerce, a source such as `cart` maps to `backend/routes/cart.py`, `backend/schema/cart.py` and `backend/services/cart_service.py`. The same pattern applies to each router. Menu search also uses `dish`. Authentication also uses `backend/services/genie_auth.py`. For Genie see `genie/routes/chat.py`, `genie/schemas/chat.py` and `genie/services/conversation_service.py`. Main means the service's `main.py`.
- A scope requires `Authorization: Bearer <commerce-token>` with that permission. MCP means a bearer obtained with `target=mcp`. Service requires `X-MCP-Service-Secret` and a subject token in JSON. Never call exchange from a browser. Login defaults to `target=commerce`.
- Braces mark required path values. Dish and restaurant IDs are strings. Session and order IDs are UUIDs. A dash means none. `?` marks optional fields, `=` a default and slashes separate choices. Omit unset query filters. Repeat array query keys. Use JSON for bodies, including `{}` for a default session. Monetary strings represent decimals in INR. Budget and approved amount accept up to 10 digits with two decimal places.
- Allow for HTTP 422 on invalid inputs, including missing required headers. FastAPI returns `{"detail":[{"loc":[...],"msg":"...","type":"..."}]}` for validation. Handlers generally return `{"detail":"..."}`. Protected calls can return 401 for missing, expired or invalid credentials and 403 for insufficient scope. Unhandled 500 responses may be plain text.

## Service rules

- Profile responses include `delivery_city_supported` derived from the restaurant catalog. A false value requires explicit location correction. The API keeps existing cart items and rejects incompatible adds with 422.
- Phase 8.3 derives delivery cities from distinct restaurant cities, including temporarily closed merchants. Profile creation and location changes trim and match case-insensitively, storing catalog spelling. Unsupported cities return 422 with `Unsupported delivery city`. Previously saved profiles remain readable. Coordinate range and paired-location rules still apply. The dataset has no city polygons or authoritative geocoder.
- Cart lines report current `conflicts` from the same checks used for adding, increasing quantity and checkout. Values are `unavailable`, `city`, `diet`, `allergens` and `unknown_allergens`. Reading a cart never grants approval. Decreases and removal remain possible. A vegetarian diet excludes egg and non-vegetarian dishes. Jain requires vegetarian and Jain-friendly. Eggetarian permits vegetarian and egg. Allergen matching is exact after trimming and lowercasing. The dataset uses `dairy` and `peanut`. No synonym conversion is performed. An empty list cannot prove safety. The missing-data guard rejects unknown information for customers with restrictions.

- Profile creation defaults to veg and an empty allergen list. PATCH rejects explicit null values and requires city, address and both coordinates together for location edits.
- Restaurant search requires paired coordinates and both for radius or distance sorting. Default sort is rating. Dish search defaults to rating and open restaurants, validates minimum ≤ maximum and defaults to no excluded allergens. Menu forces the path restaurant and removes the open filter.
- Cart POST increments and PATCH sets an absolute quantity. A 409 may describe closure, city mismatch, unavailable allergen data or structured `detail` with `message` and either `allergens` or `current_restaurant_id` and `requested_restaurant_id`. Refresh before retrying. Checkout also rejects an empty cart or missing profile. Confirmation requires `confirmed=true`, matching version, snapshot and amount, plus extra consent if flagged. See [order flow](ARCHITECTURE.md).
- Session history covers the latest ten user turns, including assistant and tool messages. Empty history has cursor 0. Save requires one initial user message, matched tool IDs and a final assistant answer without pending calls. Pass the previous `last_message_id` as `expected_last_message_id`. Genie normally handles this write. Session deletion removes the session.
- Chat preflight propagates 401/403/404 with `Unable to access conversation` and maps other upstream HTTP errors to 502 and network errors to 503. A JSON 200 can still carry `failed`, `iteration_limit` or `completed` with unsaved memory. Streaming uses [SSE](STREAMING_EVENTS.md) despite the generic OpenAPI response.
- Commerce root returns application name, running status and version 1.0.0. Its health success is healthy/connected. Genie health returns Genie/healthy.

## Commerce routes

| Method and path | Source | Access | Query or JSON body | Success | Additional errors |
|---|---|---|---|---|---|
| `POST /auth/register` | auth | Public | JSON RegisterRequest | 201 UserResponse | 409 duplicate or insert |
| `POST /auth/login` | auth | Public | Query target?: commerce/mcp JSON LoginRequest | 200 TokenResponse | 401 credentials |
| `GET /auth/me` | auth | profile:read | — | 200 UserResponse | — |
| `POST /auth/token/exchange` | auth | Service | JSON TokenExchangeRequest | 200 TokenResponse | 401 secret/token/user, 403 scopes |
| `GET /users/me/profile` | user | profile:read | — | 200 UserProfileResponse | 404 profile |
| `POST /users/me/profile` | user | profile:write | JSON UserProfileCreate | 201 UserProfileResponse | 409 duplicate/insert, 422 allergens or city |
| `PATCH /users/me/profile` | user | profile:write | JSON UserProfileUpdate | 200 UserProfileResponse | 404 profile, 409 update, 422 fields |
| `GET /restaurants` | restaurant | restaurants:read | Query query?: string length≤150 or null, city?: string or null, cuisine?: string or null, min_rating?: number≥0.0≤5.0 or string or null, price_band?: integer≥1 or null, is_open?: boolean or null, latitude?: number≥-90≤90 or null, longitude?: number≥-180≤180 or null, radius_km?: number≤100>0 or null, sort_by?: rating/price/distance, limit?: integer≥1≤100=20, offset?: integer≥0=0 | 200 RestaurantSearchResponse | — |
| `GET /restaurants/locations/cities` | restaurant | restaurants:read | — | 200 sorted string[] | — |
| `GET /restaurants/{restaurant_id}` | restaurant | restaurants:read | — | 200 RestaurantResponse | 404 resource |
| `GET /restaurants/{restaurant_id}/menu` | restaurant | menus:read | Query query?: string length≤150 or null, restaurant_id?: string or null, city?: string or null, cuisine?: string or null, veg_type?: veg/egg/nonveg or null, jain_friendly?: boolean or null, exclude_allergens?: string[] count≤30, min_price?: number≥0.0 or string or null, max_price?: number>0.0 or string or null, min_rating?: number≥0.0≤5.0 or string or null, min_spice_level?: integer 0–5 or null, max_prep_minutes?: integer>0 or null, is_open?: boolean or null=true, sort_by?: price_asc/price_desc/rating/prep_time, limit?: integer≥1≤100=20, offset?: integer≥0=0 | 200 DishSearchResponse | 404 resource |
| `GET /dishes/search` | dish | menus:read and profile:read for ETA | Query max_eta_minutes?: integer>0 or null, query?: string length≤150 or null, restaurant_id?: string or null, city?: string or null, cuisine?: string or null, veg_type?: veg/egg/nonveg or null, jain_friendly?: boolean or null, exclude_allergens?: string[] count≤30, min_price?: number≥0.0 or string or null, max_price?: number>0.0 or string or null, min_rating?: number≥0.0≤5.0 or string or null, min_spice_level?: integer 0–5 or null, max_prep_minutes?: integer>0 or null, is_open?: boolean or null=true, sort_by?: price_asc/price_desc/rating/prep_time, limit?: integer≥1≤100=20, offset?: integer≥0=0 | 200 DishSearchResponse | — |
| `GET /dishes/{dish_id}` | dish | menus:read | — | 200 DishResponse | 404 resource |
| `GET /cart` | cart | cart:read | — | 200 CartResponse | — |
| `DELETE /cart` | cart | cart:write | — | 200 CartResponse | — |
| `POST /cart/items` | cart | cart:write | JSON CartItemCreate | 200 CartResponse | 404 dish, 409 constraints, 422 quantity |
| `PATCH /cart/items/{dish_id}` | cart | cart:write | JSON CartItemUpdate | 200 CartResponse | 404 resource, 409 constraints |
| `DELETE /cart/items/{dish_id}` | cart | cart:write | — | 200 CartResponse | 404 resource |
| `GET /cart/checkout` | confirmation | checkout:prepare | — | 200 CheckoutResponse | 404 dish, 409 checkout, 422 unsupported legacy city |
| `POST /cart/preview` | confirmation | checkout:prepare | — | 200 CheckoutResponse plus pending status, confirmation_id, approval_ref and expires_at | 409 conflict |
| `POST /cart/confirm` | confirmation | orders:create | JSON ConfirmationRequest | 200 ConfirmationResponse | 400 consent, 404 dish, 409 checkout, 422 unsupported legacy city |
| `POST /orders` | order | orders:create | JSON OrderCreate | 200 OrderResponse | 404 confirmation, 409 stale, pending, expired or unauthorized approval |
| `GET /orders` | order | orders:read | Query status?: OrderStatus or null, limit?: integer≥1≤100=20, offset?: integer≥0=0 | 200 OrderListResponse | — |
| `GET /orders/{order_id}` | order | orders:read | — | 200 OrderResponse | 404 resource |
| `GET /orders/{order_id}/status` | order | orders:read | — | 200 OrderStatusResponse | 404 resource |
| `POST /genie/sessions/` | genie | MCP | JSON SessionCreate | 200 SessionResponse | — |
| `GET /genie/sessions/` | genie | MCP | Query limit?: integer≥1≤100=20, offset?: integer≥0=0 | 200 SessionResponse[] | — |
| `GET /genie/sessions/{session_id}` | genie | MCP | — | 200 SessionResponse | 404 resource |
| `PATCH /genie/sessions/{session_id}` | genie | MCP | JSON SessionUpdate | 200 SessionResponse | 404 resource |
| `DELETE /genie/sessions/{session_id}` | genie | MCP | — | 200 {success:true,message:"Conversation deleted"} | 404 resource |
| `GET /genie/sessions/{session_id}/history` | genie | MCP | — | 200 ConversationHistoryResponse | 404 resource |
| `POST /genie/sessions/{session_id}/messages` | genie | MCP | JSON SaveConversationRequest | 200 {success:true,messages_saved:integer} | 404 resource, 409 stale, 422 turn |
| `GET /` | main | Public | — | 200 {application,status,version} | — |
| `GET /health` | main | Public | — | 200 {status,database} | 503 database |

### Commerce JSON shapes

- **CartItemCreate** `dish_id: string, quantity?: integer≥1.0≤99.0=1`
- **CartItemResponse** `conflicts: string[], id: uuid, dish_id: string, name: string, quantity: integer, unit_price: string, total_price: string`
- **CartItemUpdate** `quantity: integer≥1.0≤99.0`
- **CartResponse** `restaurant_name: string or null, restaurant_city: string or null, id: uuid, user_id: uuid, restaurant_id: string or null, version: integer, authorized_budget: string or null, items: CartItemResponse[], total_items: integer, subtotal: string, budget_exceeded: boolean`
- **CheckoutResponse** `cart_id: uuid, cart_version: integer, restaurant_id: string, items: CartItemResponse[], subtotal: string, total_amount: string, snapshot_hash: string, delivery_address: string, budget_exceeded: boolean, requires_extra_confirmation: boolean`
- **ConfirmationRequest** `approval_ref?: uuid or null, cart_version: integer≥1.0, snapshot_hash: string length≥64 length≤64, approved_amount: number>0.0 or string, confirmed: boolean, extra_confirmation?: boolean=false`
- **ConfirmationResponse** `confirmation_id: uuid, cart_id: uuid, cart_version: integer, total_amount: string, expires_at: date-time, status: string`
- **ConversationHistoryResponse** `messages: ConversationMessage[], last_message_id: integer`
- **ConversationMessage** `role: user/assistant/tool, content?: string or null, tool_calls?: object[] or null, tool_call_id?: string or null`
- **DishResponse** `restaurant_name: string, restaurant_city: string, cuisine: string, id: string, restaurant_id: string, name: string, veg_type: string, jain_friendly: boolean, allergens: string[], price: string, spice_level: integer, prep_minutes: integer, rating: string`
- **DishSearchResponse** `total: integer, limit: integer, offset: integer, dishes: DishResponse[]`
- **LoginRequest** `email: email, password: string length≥1 length≤128`
- **OrderCreate** `confirmation_id: uuid`
- **OrderItemResponse** `id: uuid, dish_id: string, dish_name: string, quantity: integer, unit_price: string, subtotal: string`
- **OrderListResponse** `total: integer, limit: integer, offset: integer, orders: OrderSummaryResponse[]`
- **OrderResponse** `id: uuid, user_id: uuid, restaurant_id: string, confirmation_id: uuid, status: OrderStatus, total_amount: string, delivery_address: string, delivery_city: string, eta_minutes: integer, created_at: date-time, items: OrderItemResponse[]`
- **OrderStatus** `PLACED/ACCEPTED/PREPARING/OUT_FOR_DELIVERY/DELIVERED/CANCELLED`
- **OrderStatusHistoryResponse** `status: OrderStatus, message?: string or null, created_at: date-time`
- **OrderStatusResponse** `order_id: uuid, status: OrderStatus, eta_minutes: integer, history: OrderStatusHistoryResponse[]`
- **OrderSummaryResponse** `restaurant_name: string or null, id: uuid, restaurant_id: string, status: OrderStatus, total_amount: string, created_at: date-time`
- **RegisterRequest** `name: string length≥2 length≤100, email: email, password: string length≥8 length≤128`
- **RestaurantResponse** `id: string, name: string, city: string, cuisine: string, description: string, lat: number, lng: number, rating: string, open_hours: string, is_open: boolean, price_band: integer, distance_km?: number or null`
- **RestaurantSearchResponse** `total: integer, limit: integer, offset: integer, restaurants: RestaurantResponse[]`
- **SaveConversationRequest** `messages: ConversationMessage[] count≥2 count≤100, expected_last_message_id?: integer=0`
- **SessionCreate** `title?: string length≥1 length≤255="New Conversation"`
- **SessionResponse** `id: uuid, title: string, created_at: date-time, updated_at: date-time`
- **SessionUpdate** `title: string length≥1 length≤255`
- **TokenExchangeRequest** `subject_token: string length≥1 length≤8192, scopes: string[] count≥1 count≤20`
- **TokenResponse** `access_token: string, token_type?: string="bearer"`
- **UserDiet** `veg/jain/eggetarian/nonveg`
- **UserProfileCreate** `diet?: UserDiet, allergens?: string[] count≤30, budget?: number>0.0 or string="500.00", city: string length≥1 length≤50, address: string length≥1 length≤1000, latitude: number≥-90.0≤90.0, longitude: number≥-180.0≤180.0`
- **UserProfileResponse** `user_id: uuid, diet: UserDiet, allergens: string[], budget: string, city: string, address: string, latitude: number, longitude: number, updated_at: date-time`
- **UserProfileUpdate** `diet?: UserDiet or null, allergens?: string[] count≤30 or null, budget?: number>0.0 or string or null, city?: string length≥1 length≤50 or null, address?: string length≥1 length≤1000 or null, latitude?: number≥-90.0≤90.0 or null, longitude?: number≥-180.0≤180.0 or null`
- **UserResponse** `id: uuid, name: string, email: email`

## Genie routes

| Method and path | Source | Access | Query or JSON body | Success | Additional errors |
|---|---|---|---|---|---|
| `POST /chat/` | chat | MCP | JSON ChatRequest | 200 ChatResponse | 403/404 session, 502 upstream, 503 network |
| `POST /chat/stream` | chat | MCP | JSON ChatRequest | 200 SSE | 403/404 session, 502 upstream, 503 network |
| `GET /health` | main | Public | — | 200 {service,status} | — |

### Genie JSON shapes

- **ChatRequest** `session_id?: uuid or null, message: string length≥1 length≤4000`
- **ChatResponse** `session_id: uuid, execution_id: string, status: string, response?: string or null, iterations: integer, tools_used?: string[], memory_saved?: boolean=false, error?: string or null`
