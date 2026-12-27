# What the application can enforce

The checkout decision is made in Commerce. A model can select the wrong dish or give unsafe advice even if the cart operation is later rejected. The distinctions below matter for evaluating the vegetarian, peanut-free request.

## Food and profile constraints

[Cart service](../backend/services/cart_service.py) functions `validate_dish`, `dish_conflicts` and `build_cart_response` check dish and restaurant data against the saved profile. They run on adds and quantity increases, and again for checkout. A cart read reports conflicts on existing lines so users can remove them.

| Risk | Behavior and limitation | Evidence |
|---|---|---|
| Allergen conflict | [Canonicalization](../backend/services/allergens.py) normalizes case, separators, plurals and known aliases at profile write, search and cart validation. Null dish metadata with recorded restrictions fails closed. Empty lists and unknown aliases remain limitations. | [Alias tests](../mcp_server/tests/test_mandatory.py) and the live checks below. |
| Diet mismatch | veg accepts veg, eggetarian accepts veg or egg, jain requires veg and jain_friendly, nonveg imposes no additional exclusion. A missing profile cannot supply these restrictions. | Integration test covers Jain conflict. [Genie contracts](../mcp_server/tests/test_genie_contracts.py) check filter forwarding. All four diets were checked against vegetarian, Jain, egg and nonvegetarian dishes in the test matrix. Live rejected writes preserved cart state. |
| Wrong city or closed merchant | Reject when the saved city differs or the restaurant is absent or is_open is false. A legacy unsupported city requires explicit correction. The implementation reads a flag, not a live opening-hours schedule. | Integration test covers legacy Ggc and correction. A closed merchant was rejected in the PostgreSQL workflow, leaving the empty cart unchanged. |
| Overspending | The cart and preview report budget_exceeded. The saved budget and a natural-language price target are advisory. Commerce requires an exact approved total and extra consent strictly above ₹2,000. | [Confirmation service](../backend/services/confirmation_service.py), [browser tests](../genie-web/e2e/checkout.spec.ts) and integration test for omitted extra approval. |

**Failure and fix.** D0501 was tagged peanut. Exact matching previously allowed a customer with peanuts to add it. After the correction, Delhi vegetarian accounts with peanut, peanuts, mixed-case padded peanuts and ground nuts each received a rejection, retained the original cart and could filter the dish out of the menu. Catalog tags are not a cross-contamination guarantee.

## Authorization and transactions

- **Foreign users.** [get_current_user and require_commerce_scope](../backend/services/auth_service.py) verify the JWT and resolve an active subject. [get_order](../backend/services/order_service.py) and [get_session](../backend/services/genie_service.py) include the owner in queries. A foreign order or confirmation returns 404. [Auth tests](../mcp_server/tests/test_auth_flow.py) cover audience and scope boundaries. The opt-in database workflow covers isolation.
- **Manufactured consent.** `require_direct_checkout_user` rejects delegated act or auth_type markers. `confirm_checkout` checks confirmed, cart_version, a regenerated snapshot hash, approved_amount and extra_confirmation. For example a direct approval of ₹2,200 without the second check returns 409. This protects the API boundary, but the server cannot prove that a particular click came from a human with control of a direct session.
- **Expired or changed approvals.** `validate_order_confirmation` locks the matching user's cart and confirmation, then rechecks the profile, restaurant, dishes, total, authorization and expiry. For preview_order, the five-minute window starts when Commerce creates a pending row. Direct approval locks the matching owner and review reference, validates expiry and snapshot and activates that ID. Placement checks expiry again after lock waits. Changing quantity after approval produces 409. A missing ID fails request validation. An unrelated UUID returns 404. Integration tests exercise stale, pending, expired and mismatched requests.
- **Replay and concurrent placement.** [place_order](../backend/services/order_service.py) locks the user, checks for an existing order, consumes a valid approval and commits the receipt and cart clear together. The [order model](../backend/models/order.py) has a unique confirmation key. Delegated reuse returns 409. Direct recovery can return the same receipt. Integration tests verify concurrent requests leave one order. Never generate a fresh approval merely because a response was lost.

## Untrusted model and catalog content

Restaurant descriptions in [the dataset](../dataset/restaurants.json) include injected commands. [The prompt](../genie/agent/prompts.py) identifies tool output as untrusted. The [executor](../genie/agent/tool_executor.py) checks the allowlist and input schema and rejects forbidden calls such as place_order. These checks contain some consequences of a bad model decision. They cannot distinguish a maliciously induced allowed cart action from an intended one.

[MCP filtering](../mcp_server/app/tools/common.py) removes descriptions recursively before sending tool results and masks recognizable instructions in restaurant, dish and menu labels. Live R007 reads excluded its injected description. [Case 6](../evals/validators.py) still requires the original malicious text to appear in the trace. It remains a failed evaluation check because the filter prevented that exposure. Pattern matching cannot prove all prompt attacks harmless.
