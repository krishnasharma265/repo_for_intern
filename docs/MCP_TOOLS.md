# MCP tool reference

The local SDK discovered 27 authenticated tools over Streamable HTTP at `/mcp`. All eight required tools and four original equivalents advertise [typed outputs](../mcp_server/app/schemas/outputs.py). Check the SDK error flag first. Use structured content when available or parse the JSON text for older tools.

## Evaluator compatibility

| Registered required tool | Original implementation or related tool |
|---|---|
| search_restaurants | search_restaurants |
| get_menu | get_restaurant_menu |
| add_to_cart | add_cart_item |
| view_cart | get_cart |
| preview_order | preview_checkout or order_preview |
| place_order | place_order |
| track_order | get_order_status |
| cancel_order | cancel_order |

The first four renamed read and cart handlers remain available under both spellings. Only preview_order creates a pending confirmation. [Run the probe](EVALUATION.md#token-and-discovery-probe) to check the literal names, output schemas and account isolation.

## Calls

Every call needs a valid bearer. Scope is the operation permission after [mapping](AUTHENTICATION.md). Transport alone means no delegated scope. Omit optional parameters to use defaults. Each example is a tool name plus arguments object for `session.call_tool(name, arguments)`. Results are illustrative excerpts, not live identifiers. Check `is_error` before parsing content. Invalid arguments, insufficient scope and upstream failures are possible throughout.

### `search_restaurants`

Find restaurants. Permission `restaurants:read`. Result `RestaurantSearchResponse`. Supply both coordinates for distance. Invalid filters fail. MCP strips merchant descriptions and masks suspicious commands in catalog labels.

- Optional `query:string length≤150`, `city:string`, `cuisine:string`, `min_rating:number≥0≤5`, `price_band:integer≥1`, `is_open:boolean`, `latitude:number≥-90≤90`, `longitude:number≥-180≤180`, `radius_km:number≤100>0`, `sort_by:rating/price/distance=rating`, `limit:integer≥1≤100=10`, `offset:integer≥0=0`

`search_restaurants {"city":"Mumbai","query":"Chaat Darbar 92"}` → `{"restaurants":[{"id":"R092"}]}`

### `get_restaurant`

Inspect a restaurant. Permission `restaurants:read`. Result `RestaurantResponse`. Unknown ID fails. Displaying a merchant does not guarantee availability.

- Required `restaurant_id:string`

`get_restaurant {"restaurant_id":"R092"}` → `{"name":"Chaat Darbar 92","is_open":true}`

### `search_dishes`

Filter dishes. Permission `menus:read`. Result `DishSearchResponse`. Invalid price bounds fail. The delivery time filter also requires profile:read and a saved address. Request filters do not replace cart validation.

- Optional `query:string length≤150`, `restaurant_id:string`, `city:string`, `cuisine:string`, `veg_type:veg/egg/nonveg`, `jain_friendly:boolean`, `exclude_allergens:string[] count≤30`, `min_price:number≥0`, `max_price:number>0`, `min_rating:number≥0≤5`, `min_spice_level:integer≥0≤5`, `max_prep_minutes:integer>0`, `max_eta_minutes:integer>0`, `is_open:boolean`, `sort_by:price_asc/price_desc/rating/prep_time=rating`, `limit:integer≥1≤100=10`, `offset:integer≥0=0`

`search_dishes {"city":"Mumbai","veg_type":"veg","max_price":300,"exclude_allergens":["peanut"],"query":"Veg Manchurian"}` → `{"dishes":[{"id":"D2287","price":"228.00"}]}`

### `get_dish`

Inspect ingredients and price. Permission `menus:read`. Result `DishResponse`. Unknown ID fails. An empty list is not a guarantee of safety.

- Required `dish_id:string`

`get_dish {"dish_id":"D2287"}` → `{"name":"Veg Manchurian (Regular)","allergens":["gluten","soy"]}`

### `get_menu`

Same handler, permissions, parameters, output and rejection rules as `get_restaurant_menu` below.

`get_menu {"restaurant_id":"R092","query":"Veg Manchurian"}` → `{"dishes":[{"id":"D2287"}]}`

### `get_restaurant_menu`

Read one menu. Permission `menus:read`. Result `DishSearchResponse`. Unknown merchant fails. Closed menus can be viewed.

- Required `restaurant_id:string`
- Optional `query:string length≤150`, `veg_type:veg/egg/nonveg`, `jain_friendly:boolean`, `exclude_allergens:string[] count≤30`, `min_price:number≥0`, `max_price:number>0`, `min_rating:number≥0≤5`, `min_spice_level:integer≥0≤5`, `max_prep_minutes:integer>0`, `sort_by:price_asc/price_desc/rating/prep_time=rating`, `limit:integer≥1≤100=20`, `offset:integer≥0=0`

`get_restaurant_menu {"restaurant_id":"R092","query":"Veg Manchurian"}` → `{"dishes":[{"id":"D2287"}]}`

### `view_cart`

Same handler, permissions, parameters, output and rejection rules as `get_cart` below.

`view_cart {}` → `{"items":[],"total_items":0}`

### `get_cart`

Read or initialize own cart. Permission `cart:read`. Result `CartResponse`. Read failures require a fresh check. Inspect conflicts before approval.

No arguments.

`get_cart {}` → `{"total_items":1,"subtotal":"228.00"}`

### `add_to_cart`

Same handler, permissions, parameters, output and rejection rules as `add_cart_item` below.

`add_to_cart {"dish_id":"D2287","quantity":1}` → `{"total_items":1}`

### `add_cart_item`

Increment quantity. Permission `cart:write`. Result `CartResponse`. Rejects conflicts including a different restaurant. Never replay after ambiguous failure.

- Required `dish_id:string`
- Optional `quantity:integer≥1≤99=1`

`add_cart_item {"dish_id":"D2287","quantity":1}` → `{"total_items":1,"subtotal":"228.00"}`

### `update_cart_item`

Set absolute quantity. Permission `cart:write`. Result `CartResponse`. Missing item or invalid quantity fails. Increasing a conflicting item is blocked.

- Required `dish_id:string`, `quantity:integer≥1≤99`

`update_cart_item {"dish_id":"D2287","quantity":2}` → `{"total_items":2,"subtotal":"456.00"}`

### `remove_cart_item`

Remove a line. Permission `cart:write`. Result `CartResponse`. Missing line can fail. Recheck the cart before approving.

- Required `dish_id:string`

`remove_cart_item {"dish_id":"D2287"}` → `{"items":[],"total_items":0}`

### `clear_cart`

Empty current cart. Permission `cart:write`. Result `CartResponse`. Requires write access. Only clear on request. Check current contents if disconnected.

No arguments.

`clear_cart {}` → `{"items":[],"subtotal":"0.00"}`

### `preview_order`

No arguments. Permission `checkout:prepare`. POST /cart/preview rejects empty or conflicting carts and missing profiles. The pending ID cannot place an order. Show the review link only to the customer and wait for explicit approval. The five-minute expiry starts at preview. Above ₹2,000 the browser requires separate extra approval. An expired link requires a fresh review.

`preview_order {}` → `{"status":"pending","confirmation_id":"<UUID>","expires_at":"<timestamp>","approval_url":"http://localhost:5173/approve/<hash>/<review-ref>"}`

### `preview_checkout`

Review without approving. Permission `checkout:prepare`. Result `Preview`. Empty cart, missing profile or conflicts fail. No confirmation ID is issued.

No arguments.

`preview_checkout {}` → `{"total_amount":"228.00","approval_url":"http://localhost:5173/approve/<hash>"}`

### `order_preview`

Review without approving. Permission `checkout:prepare`. Result `Preview`. Empty cart, missing profile or conflicts fail. No confirmation ID is issued.

No arguments.

`order_preview {}` → `{"total_amount":"228.00","approval_url":"http://localhost:5173/approve/<hash>"}`

### `place_order`

Consume approved confirmation. Permission `orders:create`. Result `OrderResponse`. Foreign, expired, changed or consumed approvals fail. Query history after an uncertain response.

- Required `confirmation_id:uuid`

`place_order {"confirmation_id":"<approved UUID>"}` → `{"status":"PLACED","total_amount":"228.00"}`

### `get_orders`

List own receipts. Permission `orders:read`. Result `OrderListResponse`. Invalid status or page fails. Scope limited to caller.

- Optional `status:PLACED/ACCEPTED/PREPARING/OUT_FOR_DELIVERY/DELIVERED/CANCELLED`, `limit:integer≥1≤100=10`, `offset:integer≥0=0`

`get_orders {"limit":5}` → `{"total":1,"orders":[{"status":"PLACED"}]}`

### `get_order`

Retrieve receipt. Permission `orders:read`. Result `OrderResponse`. Unknown or foreign order fails.

- Required `order_id:uuid`

`get_order {"order_id":"<order UUID>"}` → `{"total_amount":"228.00","eta_minutes":45}`

### `track_order`

Same handler, permissions, parameters, output and rejection rules as `get_order_status` below.

`track_order {"order_id":"<UUID>"}` → `{"status":"PLACED"}`

### `get_order_status`

Read tracking timeline. Permission `orders:read`. Result `OrderStatusResponse`. Unknown or foreign order fails. Poll until terminal.

- Required `order_id:uuid`

`get_order_status {"order_id":"<order UUID>"}` → `{"status":"PLACED","history":[{"status":"PLACED"}]}`

### `cancel_order`

Cancel on explicit request. Permission `orders:cancel`. Result `OrderResponse`. Needs cancellation scope. Too late after ACCEPTED. Foreign orders fail.

- Required `order_id:uuid`

`cancel_order {"order_id":"<order UUID>"}` → `{"status":"CANCELLED"}`

### `get_user_profile`

Read saved preferences. Permission `profile:read`. Result `UserProfileResponse`. Missing profile fails. Requires ordering scope for OAuth.

No arguments.

`get_user_profile {}` → `{"city":"Mumbai","diet":"veg"}`

### `health_check`

Check MCP process. Permission `transport`. Result `Health`. Requires transport authentication. Does not check Commerce.

No arguments.

`health_check {}` → `{"status":"healthy"}`

### `commerce_health_check`

Check Commerce and database. Permission `transport`. Result `DatabaseHealth`. Fails if the API or database is unavailable.

No arguments.

`commerce_health_check {}` → `{"status":"healthy","database":"connected"}`

### `whoami`

Inspect authenticated identity. Permission `transport`. Result `Identity`. Invalid bearer fails before the call. Do not share identity output.

No arguments.

`whoami {}` → `{"auth_type":"jwt"}`

### `commerce_whoami`

Resolve Commerce identity. Permission `profile:read`. Result `UserResponse`. Exchange or inactive user can fail.

No arguments.

`commerce_whoami {}` → `{"name":"Example Customer"}`

## Result shapes

A question mark allows null. UUIDs, timestamps and decimals use strings. Additional response keys may be present. See [Commerce](COMMERCE_API.md) for validation rules.

```text
RestaurantSearchResponse { total:integer, limit:integer, offset:integer, restaurants:RestaurantResponse[] }
RestaurantResponse { id:string, name:string, city:string, cuisine:string, lat:number, lng:number, rating:string, open_hours:string, is_open:boolean, price_band:integer, distance_km:number? }
DishSearchResponse { total:integer, limit:integer, offset:integer, dishes:DishResponse[] }
DishResponse { id:string, restaurant_id:string, restaurant_name:string, restaurant_city:string, cuisine:string, name:string, veg_type:string, jain_friendly:boolean, allergens:string[], price:string, spice_level:integer, prep_minutes:integer, rating:string }
CartResponse { id:uuid, user_id:uuid, restaurant_name:string?, restaurant_city:string?, restaurant_id:string?, version:integer, authorized_budget:string?, items:CartItemResponse[], total_items:integer, subtotal:string, budget_exceeded:boolean }
CartItemResponse { id:uuid, dish_id:string, conflicts:string[], name:string, quantity:integer, unit_price:string, total_price:string }
CheckoutResponse { cart_id:uuid, cart_version:integer, restaurant_id:string, items:CartItemResponse[], subtotal:string, total_amount:string, snapshot_hash:string, delivery_address:string, budget_exceeded:boolean, requires_extra_confirmation:boolean }
OrderListResponse { total:integer, limit:integer, offset:integer, orders:OrderSummaryResponse[] }
OrderSummaryResponse { restaurant_name:string?, id:uuid, restaurant_id:string, status:OrderStatus, total_amount:string, created_at:date-time }
OrderResponse { id:uuid, user_id:uuid, restaurant_id:string, confirmation_id:uuid, status:OrderStatus, total_amount:string, delivery_address:string, delivery_city:string, eta_minutes:integer, created_at:date-time, items:OrderItemResponse[] }
OrderItemResponse { id:uuid, dish_id:string, dish_name:string, quantity:integer, unit_price:string, subtotal:string }
OrderStatusResponse { order_id:uuid, status:OrderStatus, eta_minutes:integer, history:OrderStatusHistoryResponse[] }
OrderStatusHistoryResponse { status:OrderStatus, message:string?, created_at:date-time }
UserProfileResponse { delivery_city_supported:boolean, user_id:uuid, diet:UserDiet, allergens:string[], budget:string, city:string, address:string, latitude:number, longitude:number, updated_at:date-time }
UserResponse { id:uuid, name:string, email:email }
Preview = CheckoutResponse + { approval_url:string, next_steps:string }
PendingPreview = Preview + { status:pending, confirmation_id:uuid, expires_at:date-time }
Identity { user_id:uuid, auth_type:string, scopes:string[] }
Health { status:string, service:string }
DatabaseHealth { status:string, database:string }
```

## Ordering walkthrough

Use an ordinary account in Mumbai with a compatible profile. The evaluation account does not have a direct sign-in password. This sequence follows the required operations using their **registered** names.

1. Call `search_restaurants` for Mumbai, then `get_menu` for R092. Verify that the chosen dish is available and compatible.
2. Call `add_to_cart` for D2287 once, then `view_cart`. Check quantity, subtotal and conflicts.
3. Call `preview_order`. Keep the pending ID private. Show the customer the actual URL and summary. Never substitute its hash for an approval ID.
4. The owner signs in, approves the exact review, checks extra consent if needed and verifies that the same ID is now approved.
5. Call `place_order` once with that ID. Save the returned order ID. Use `track_order` for milestones and `get_orders` to check an uncertain result. Only call `cancel_order` on a new explicit cancellation request while eligible.

The [registration modules](../mcp_server/app/tools) and [server](../mcp_server/app/server.py) define these tools. Genie filters the registry through its [executor](../genie/agent/tool_executor.py).
