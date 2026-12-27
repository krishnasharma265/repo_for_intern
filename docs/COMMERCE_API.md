# Commerce REST API

Use `http://localhost:8000` directly. The browser prefixes these paths with `/api/commerce`. [FastAPI docs](http://localhost:8000/docs) and [OpenAPI JSON](http://localhost:8000/openapi.json) expose the mounted routes. The list below covers all 36 application operations. Bodies use JSON. Send decimal amounts back unchanged as strings.

## Accounts and credentials

| Method and path | Authorization | Input and result |
|---|---|---|
| GET / | Public | Application name, status and version |
| GET /health | Public | Database check, 200 or 503 |
| POST /auth/register | Public | name, email, password (8–128 characters). Returns 201 with id, name, email |
| POST /auth/login | Public | email and password. Query target=commerce (default) or mcp. Returns access_token and token_type |
| GET /auth/me | profile:read | Current id, name and email |
| POST /auth/token/exchange | MCP service only | X-MCP-Service-Secret header plus subject_token and scopes array. Returns a delegated JWT |
| POST /api/eval/token | Only when EVAL_ENABLED | diet and city, optional allergens and budget. Returns token. [Probe](EVALUATION.md#token-and-discovery-probe) |
| GET /users/me/profile | profile:read | Saved profile or 404 |
| POST /users/me/profile | profile:write | Create with city, address, latitude, longitude. Returns 201 with profile |
| PATCH /users/me/profile | profile:write | Partial changes. Send all four location fields together |

Scopes above and below refer to **Commerce JWTs**. Use the login response as an Authorization bearer. Do not pass an MCP token directly to cart or order routes. The session routes below are the exception.

Example profile body for a synthetic customer, followed by selected fields of its response.

```json
{"city":"Mumbai","address":"Test Lane","latitude":19.0,"longitude":73.0,"diet":"veg","allergens":["peanut"],"budget":"500.00"}
```

```json
{"city":"Mumbai","delivery_city_supported":true,"diet":"veg","allergens":["peanut"],"budget":"500.00"}
```

## Catalog

| Method and path | Scope | Result |
|---|---|---|
| GET /restaurants | restaurants:read | total, limit, offset, restaurants |
| GET /restaurants/locations/cities | restaurants:read | Distinct service city names including closed merchants |
| GET /restaurants/{restaurant_id} | restaurants:read | Restaurant details |
| GET /restaurants/{restaurant_id}/menu | menus:read | Paged dishes for the path restaurant, even if closed |
| GET /dishes/search | menus:read | total, limit, offset, dishes |
| GET /dishes/{dish_id} | menus:read | Dish with restaurant name, city and cuisine |

Restaurant query fields are query, city, cuisine, min_rating, price_band, is_open, latitude, longitude, radius_km, sort_by, limit and offset. Sort by rating, price or distance. Provide both coordinates for a radius or distance sort. price_band describes the restaurant.

Dish query fields are query, restaurant_id, city, cuisine, veg_type, jain_friendly, exclude_allergens, min_price, max_price, min_rating, min_spice_level, max_prep_minutes, is_open, sort_by, limit and offset. Repeat exclude_allergens for multiple values. Sort by rating, price_asc, price_desc or prep_time. Dish search defaults to open restaurants. The menu handler overrides restaurant_id and is_open. Dish responses include spice_level. Use min_spice_level=3 for spicy dishes. Only /dishes/search accepts max_eta_minutes. It additionally requires profile:read, restricts results to the saved city and compares preparation plus estimated travel against the deadline.

```http
GET /restaurants?city=Mumbai&is_open=true&min_rating=4
GET /restaurants/R092/menu?veg_type=veg&max_price=300
GET /dishes/search?city=Mumbai&veg_type=veg&exclude_allergens=peanut&max_price=300
```

A matching dish can include the following fields. Preparation time excludes delivery.

```json
{"id":"D2287","name":"Veg Manchurian (Regular)","restaurant_id":"R092","price":"228.00","allergens":["gluten","soy"],"prep_minutes":25}
```

## Cart, approval and orders

| Method and path | Scope | Behavior |
|---|---|---|
| GET /cart | cart:read | Get or initialize the owner's versioned cart |
| POST /cart/items | cart:write | Increment with `{"dish_id":"D2287","quantity":1}` |
| PATCH /cart/items/{dish_id} | cart:write | Set absolute quantity with `{"quantity":2}` |
| DELETE /cart/items/{dish_id} | cart:write | Remove one dish |
| DELETE /cart | cart:write | Clear all lines |
| GET /cart/checkout | checkout:prepare | Revalidate and return preview, hash and extra approval flag |
| POST /cart/preview | checkout:prepare | Create a five-minute pending ID and separate approval_ref. No request body |
| POST /cart/confirm | orders:create, direct only | Verify consent. Supply approval_ref to activate the matching pending ID, or omit for direct approval |
| POST /orders | orders:create | Consume confirmation and return order |
| GET /orders | orders:read | Optional status, limit and offset. Returns paged summaries |
| GET /orders/{order_id} | orders:read | Order, receipt lines and ETA |
| GET /orders/{order_id}/status | orders:read | order_id, status, eta_minutes and history |
| POST /orders/{order_id}/cancel | orders:cancel | Cancel PLACED or ACCEPTED. An already cancelled order returns its existing state |

Cart writes return the cart including line prices, conflicts, version, subtotal and budget_exceeded. Quantity is 1–99. Do not automatically repeat an increment after a lost response.

Example approval data flow in Python with a logged-in Commerce client. The two booleans must come from separate explicit human actions. Display the complete review before invoking this function.

```python
def approve(client, preview, consent, extra):
    if not consent or (preview["requires_extra_confirmation"] and not extra):
        raise ValueError("Approval still required")
    r = client.post("/cart/confirm", json={
        "cart_version": preview["cart_version"],
        "snapshot_hash": preview["snapshot_hash"],
        "approved_amount": preview["total_amount"],
        "confirmed": consent, "extra_confirmation": extra,
    })
    r.raise_for_status()
    return r.json()  # confirmation_id, cart_id, cart_version, total_amount, expires_at, status
```

For a separate placement action send only `{"confirmation_id":"<approved UUID>"}` to POST /orders. The resulting status starts at PLACED and progresses through ACCEPTED, PREPARING, OUT_FOR_DELIVERY and DELIVERED. [Timing and transactions](../ARCHITECTURE.md#placement-and-delivery) explain why the simulator can finish before the quoted ETA.

## Conversation persistence

All seven routes use a Twiggy MCP-audience JWT and check session ownership. External OAuth tokens are for MCP.

| Method and path | Body or query and result |
|---|---|
| POST /genie/sessions/ | Optional title in an object. Returns session |
| GET /genie/sessions/ | limit, offset. Returns session array |
| GET /genie/sessions/{session_id} | id, title and timestamps |
| PATCH /genie/sessions/{session_id} | title. Returns updated session |
| DELETE /genie/sessions/{session_id} | Delete owned session |
| GET /genie/sessions/{session_id}/history | Recent messages and last_message_id |
| POST /genie/sessions/{session_id}/messages | messages and optional expected_last_message_id for concurrency control |

## Failures

FastAPI returns a detail string, a structured detail or a validation array. For example a stale approval can return 409 with `{"detail":"Cart has changed. Review checkout again"}`. A missing consent flag fails validation, while explicit false returns 400. Expect 401 for a wrong audience, 403 for disallowed delegation, 404 for an inaccessible resource, 409 for a state conflict and 422 for an invalid city or malformed request. Refresh and obtain new consent after a change. Never assume placement from model text.
