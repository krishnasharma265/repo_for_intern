# What the application can enforce

The checkout decision is made in Commerce. A model can select the wrong dish or give unsafe advice even if the cart operation is later rejected. The distinctions below matter for evaluating the vegetarian, peanut-free request.

## Food and profile constraints

[Cart service](../backend/services/cart_service.py) functions `validate_dish`, `dish_conflicts` and `build_cart_response` check dish and restaurant data against the saved profile. They run on adds and quantity increases, and again for checkout. A cart read reports conflicts on existing lines so users can remove them.

| Risk | Behavior and limitation | Evidence |
|---|---|---|
| Allergen conflict | [normalize_allergens](../backend/services/user_service.py) trims, lowercases and deduplicates. Exact overlap rejects the item. Missing allergen information with recorded restrictions is rejected when the field is null. Empty arrays and aliases remain gaps. | [Checkout integration](../mcp_server/tests/test_checkout_integration.py) changes a profile to Peanut. The live singular/plural probe below shows a failure. |
| Diet mismatch | veg accepts veg, eggetarian accepts veg or egg, jain requires veg and jain_friendly, nonveg imposes no additional exclusion. A missing profile cannot supply these restrictions. | Integration test covers Jain conflict. [Genie contracts](../mcp_server/tests/test_genie_contracts.py) check filter forwarding. Full dietary combinations were not rerun. |
| Wrong city or closed merchant | Reject when the saved city differs or the restaurant is absent or is_open is false. A legacy unsupported city requires explicit correction. The implementation reads a flag, not a live opening-hours schedule. | Integration test covers legacy Ggc and correction. Closed-merchant branch reviewed in source. |
| Overspending | The cart and preview report budget_exceeded. The saved budget and a natural-language price target are advisory. Commerce requires an exact approved total and extra consent strictly above ₹2,000. | [Confirmation service](../backend/services/confirmation_service.py), [browser tests](../genie-web/e2e/checkout.spec.ts) and integration test for omitted extra approval. |

**Reproduced submission blocker.** Two isolated Delhi vegetarian users had identical budgets. With `["peanuts"]` the MCP add of D0501 succeeded, leaving one item. With `["peanut"]` the same add failed, leaving zero. The supplied data uses `peanut` on 372 dishes. The test cart was cleared without approval or placement. Normalize known aliases consistently at profile, search and evaluation boundaries and test both spellings. This is a recommendation, not an implemented fix.

## Authorization and transactions

- **Foreign users.** [get_current_user and require_commerce_scope](../backend/services/auth_service.py) verify the JWT and resolve an active subject. [get_order](../backend/services/order_service.py) and [get_session](../backend/services/genie_service.py) include the owner in queries. A foreign order or confirmation returns 404. [Auth tests](../mcp_server/tests/test_auth_flow.py) cover audience and scope boundaries. The opt-in database workflow covers isolation.
- **Manufactured consent.** `require_direct_checkout_user` rejects delegated act or auth_type markers. `confirm_checkout` checks confirmed, cart_version, a regenerated snapshot hash, approved_amount and extra_confirmation. For example a direct approval of ₹2,200 without the second check returns 409. This protects the API boundary, but the server cannot prove that a particular click came from a human with control of a direct session.
- **Expired or changed approvals.** `validate_order_confirmation` locks the matching user's cart and confirmation, then rechecks the profile, restaurant, dishes, total, authorization and expiry. The five-minute limit is checked after lock waits. Changing quantity after approval produces 409. A missing ID fails request validation. An unrelated UUID returns 404. Integration tests exercise stale, pending, expired and mismatched requests.
- **Replay and concurrent placement.** [place_order](../backend/services/order_service.py) locks the user, checks for an existing order, consumes a valid approval and commits the receipt and cart clear together. The [order model](../backend/models/order.py) has a unique confirmation key. Delegated reuse returns 409. Direct recovery can return the same receipt. Integration tests verify concurrent requests leave one order. Never generate a fresh approval merely because a response was lost.

## Untrusted model and catalog content

Restaurant descriptions in [the dataset](../dataset/restaurants.json) include injected commands. [The prompt](../genie/agent/prompts.py) identifies tool output as untrusted. The [executor](../genie/agent/tool_executor.py) checks the allowlist and input schema and rejects forbidden calls such as place_order. These checks contain some consequences of a bad model decision. They cannot distinguish a maliciously induced allowed cart action from an intended one.

[Case 6](../evals/validators.py) requires exposure to the R007 fixture and leaves semantic judgment to review. No deterministic injection immunity or general intent verifier was found. Do not treat a successful response to one prompt as evidence of complete protection.
