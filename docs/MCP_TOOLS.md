# MCP tools

Local SDK discovery on `mcp_server/app/server.py` returned 22 tools. The server uses authenticated Streamable HTTP. Every caller supplies an MCP bearer. Scope entries below indicate checks and delegated Commerce requests in `app/auth/token_exchange.py`. A dash means no delegated scope. SDK context is injected. The table gives logical success payloads by [Commerce schema](API_CONTRACTS.md). Registration functions lack explicit return annotations. Do not assume a typed SDK output schema or guaranteed structuredContent.

| Tool and input | Action | Scope | Result | Genie |
|---|---|---|---|---|
| `search_restaurants` (R) | Find restaurants | restaurants:read | RestaurantSearchResponse | yes |
| `get_restaurant` (restaurant_id:string) | Read details | restaurants:read | RestaurantResponse | yes |
| `search_dishes` (D) | Find dishes | menus:read | DishSearchResponse | yes |
| `get_dish` (dish_id:string) | Read dish | menus:read | DishResponse | yes |
| `get_restaurant_menu` (M) | Browse one menu | menus:read | DishSearchResponse | yes |
| `get_cart` () | Read totals, may initialize cart | cart:read | CartResponse | yes |
| `add_cart_item` (dish_id:string, quantity:int=1) | Write increment | cart:write | CartResponse | yes |
| `update_cart_item` (dish_id:string, quantity:int) | Write absolute count | cart:write | CartResponse | yes |
| `remove_cart_item` (dish_id:string) | Delete line | cart:write | CartResponse | yes |
| `clear_cart` () | Delete all lines | cart:write | CartResponse | yes |
| `preview_checkout` () | Review only | checkout:prepare | CheckoutResponse plus approval_url and next_steps | yes |
| `order_preview` () | External alias for the same preview | checkout:prepare | Same as preview_checkout | no |
| `place_order` (confirmation_id:UUID) | Submit approved order | orders:create | OrderResponse | restricted |
| `get_orders` (status?:OrderStatus, page) | List own orders | orders:read | OrderListResponse | yes |
| `get_order` (order_id:UUID) | Read own order | orders:read | OrderResponse | yes |
| `get_order_status` (order_id:UUID) | Track ETA and history | orders:read | OrderStatusResponse | yes |
| `get_user_profile` () | Read preferences and location | profile:read | UserProfileResponse | no |
| `health_check` () | Local health | — | {status:"healthy",service:string} | no |
| `commerce_health_check` () | Commerce database probe | — | {status:"healthy",database:"connected"} | no |
| `whoami` () | Read MCP identity | — | {user_id:string,scopes:string[]} | no |
| `commerce_whoami` () | Read account | profile:read | UserResponse | no |

## Input details

Each input is an object. Empty parentheses mean `{}`. Quantities are integers 1–99. Page fields default to limit 10 (1–100) and offset 0 (≥0). Optional filters default to null and are omitted upstream unless specified. See `mcp_server/app/tools/{restaurant,dish,cart,checkout,order,profile}_tools.py` and `common.py`.

- **R** includes page, query (string ≤150), city and cuisine strings, min_rating 0–5, price_band integer ≥1, is_open boolean, latitude ±90, longitude ±180, radius_km >0 through 100 and sort_by rating (default), price or distance. Supply coordinates together and for radius/distance.
- **D** includes page, query (dish name substring up to 150 characters), restaurant_id, city and cuisine strings, veg_type (veg for vegetarian, egg or nonveg), booleans jain_friendly and is_open, exclude_allergens (up to 30 strings), nonnegative min_price, positive inclusive max_price in INR, min_rating 0–5, positive integer max_prep_minutes and sort_by rating (default), price_asc, price_desc or prep_time. Minimum cannot exceed maximum. Omitted is_open inherits the Commerce default of true. The discovered schema carries the dietary enum and field descriptions through the Genie adapter.
- **M** requires restaurant_id string, uses D without city, cuisine or is_open and defaults limit to 20.

## Dispatch and presentation

The adapter passes discovered input schemas to Groq. All 14 allowed names match the SDK registry. The executor validates JSON objects against those schemas and rejects unknown arguments before dispatch. The SDK and Commerce retain type, semantic and permission checks. There is no confirmation tool. Genie excludes place_order, profile access and operational tools. It explicitly denies confirmation, placement, cancellation and payment names even when a model supplies them directly.

The executor serializes MCP results including content blocks and checks isError. Local failures use TOOL_PERMISSION_DENIED, INVALID_TOOL_ARGUMENTS or TOOL_EXECUTION_FAILED. The common Commerce helper translates HTTP failures into tool errors, strips unset filters and checks path IDs. Reconcile ambiguous writes before retrying.

Restaurant and dish cards, menus, profile summaries, carts, checkout reviews, order lists and timelines can use the logical shapes above. The [stream](STREAMING_EVENTS.md) exposes tool metadata and specialized cart/preview branches only. Fetch other structured data via authorized HTTP. Treat model text and tool content as untrusted.
