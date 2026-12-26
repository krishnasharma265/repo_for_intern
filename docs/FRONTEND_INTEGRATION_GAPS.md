# Frontend integration gaps

**READY WITH LIMITATIONS** on revision `f37c9927a481`. The [verification record](../PROGRESS.md) covers live loopback services with a mocked model.

## Resolved in Phase 6.0.1

| Previous defect | Resolution | Evidence |
|---|---|---|
| Missing approval state | Added CONFIRMED to Python and PostgreSQL while preserving PENDING | Migration round trip and refused populated downgrade. Pending, expired and stale submissions rejected. |
| Unbound checkout lock | Moved the helper into the validator module and checked expiry after locking | Concurrent POST requests returned the same order and the owner had one order. |
| Missing ETA field | Order property exposes the stored estimate to Pydantic and tracking | Create, replay, detail and history status returned the expected estimate. |
| Tool mismatch | Shared cart mutation names and checked discovered schemas against the allowlist | 14 allowed tools match. Live MCP search, menu, cart and checkout preview passed. |

## Remaining deployment and product limitations

| Severity | Evidence and frontend impact | Recommended resolution | Backend change? |
|---|---|---|---|
| High for new environments | Historical revisions `87bc6c7d3e41` and `d8838e4353e1` remove the same constraint. Empty database upgrades fail. | See test bootstrap in PROGRESS.md and approve a separate historical migration repair. | Yes for automatic bootstrap |
| High | `backend/main.py` and `genie/main.py` lack CORS setup. Direct cross-origin browser calls can fail preflight. | Use the selected Vite and production same-origin proxy strategy in SECURITY.md. Browser validation is pending. | No with gateway |
| High | `backend/routes/auth.py` and `services/genie_auth.py` under backend require separate audiences across features. Login returns one token and there is no refresh route. | Plan separate authenticated sessions and reauthentication. Never expose exchange credentials. | No for separate login, yes for new issuance flows |
| High | `backend/routes/genie.py` accepts owner-authored turns including tool messages. `genie/agent/tool_executor.py` permits clear_cart without independent consent proof. | Treat history as untrusted and require verified intent for destructive actions. Review persistence permissions. | Yes for server enforcement |
| Medium | `genie/routes/chat.py` saves memory after side effects. `backend/services/genie_service.py` can reject a stale turn and returns only ten recent turns. | Serialize requests per session, handle unsaved memory and reconcile cart and orders. Add pagination if full history is required. | No for recovery, yes for older turns |
| Medium | `genie/agent/engine.py` emits metadata for generic tools. `genie/routes/chat.py` offers no stream replay or cancellation endpoint. | Use HTTP reads for cards, abort fetch and reconcile after interruption. | No for fallback, yes for replay or generic result events |
| Medium | `backend/routes/order.py` and `backend/workers/order_simulator.py` provide polling and simulated progress only. No cancellation, payment or courier stream is mounted. | Label simulation, poll status and omit unavailable actions. | No for polling, yes for additional features |
| Medium | `backend/services/confirmation_service.py` and `backend/workers/order_simulator.py` use local constants despite similar settings in `backend/core/config.py`. | Use returned flags and expiry. Verify actual simulator timing. Align settings before relying on overrides. | Yes for configurable behavior |

## Phase 6.8 discovery investigation

The isolated Phase 6.7 history contained four search_dishes calls for Pune at max_price 300. Replaying the recorded filters through authenticated Commerce against the same synthetic catalog gave these results.

| Additional argument | HTTP | Matches |
|---|---|---|
| veg_type=vegetarian | 422 | Invalid enum |
| query=vegetarian | 200 | 0 |
| query=veg | 200 | 0 |
| veg_type=VEG | 422 | Invalid enum |
| veg_type=veg (control) | 200 | 2 |

A new live Groq turn repeated uppercase VEG and a vegetarian name search. An explicit second turn with lowercase veg returned both records through MCP, matching direct HTTP. The failures came from model arguments. The two empty responses were correct name matches for Garden Paneer and Test Dal. The dataset had both diet tags. The inclusive maximum of 180 returned Garden Paneer alone. Mixed-case pUnE matched both, while surrounding spaces matched neither.

In mcp_server/app/tools/dish_tools.py, search_dishes and get_restaurant_menu previously exposed veg_type as an unrestricted optional string. The tool descriptions and genie/agent/prompts.py give insufficient guidance on the enum and name matching. genie/mcp_client/adapter.py forwards the discovered schema. Validation in genie/agent/tool_executor.py therefore admitted the strings before Commerce rejects them. MCP omits None and preserves false, zero and empty strings. An empty name query is ignored by the service. A blank diet is invalid. backend/schema/dish.py constrains diet and price. backend/services/dish_service.py combines the filters, matches dish names by substring, matches restaurant IDs exactly and compares cities case-insensitively without trimming.

**Implemented in Phase 6.9.** In mcp_server/app/tools/dish_tools.py use Literal["veg", "egg", "nonveg"] | None for both diet parameters and document query as a dish name, with vegetarian mapped to veg_type=veg. Align max_price with gt=0, name length with 150 and excluded allergens with 30. Test generated schemas, rejected variants and forwarded parameters. Commerce filtering needs no change.

**Optional future correlation.** Generic tool events carry no ordered result identifiers. Persisted tool messages can identify a call and its outcome but expose untyped payloads without a supported public catalog projection. For inline cards, define a discriminated discovery.results event in a proposed genie/schemas/catalog.py. Include tool_call_id, tool_name and either kind="restaurants" with restaurant_ids or kind="dishes" with dish_ids in returned order. In a proposed genie/agent/discovery.py validate successful allowlisted MCP results and project bounded ID arrays only. Emit from genie/agent/engine.py after successful completion using the existing event serializer, scoped to the active turn. Require a matching call and refresh records from Commerce. Document in STREAMING_EVENTS.md and add a frontend decoder before use. No extension has been implemented.

## Phase 6.9 verification and remaining gaps

The MCP dish search and menu corrections are active. The existing Genie adapter retains both the dietary enum and descriptions. A live Groq search generated city Pune, veg_type veg and max_price 300. Both MCP and direct Commerce found two records in the isolated three-dish catalog. A language model may still misunderstand requests, omit tool calls or supply invalid arguments. One initial follow-up lacked a cart event. A separate live session executed get_cart and update_cart_item successfully.

The browser observes its active Genie stream and explicit Commerce reads. There is no cross-client push feed, cancellation receipt, conditional cart write or atomic restaurant replacement. A late commit can occur after the bounded follow-up read. Use Refresh cart before repeating a change. Commerce supplies restaurant_id without a display name and a subtotal without delivery fees or a final order total. The direct clear action requires confirmation. Independent server enforcement of intent for Genie clear_cart remains a separate approval decision.

## Phase 6.10 checkout boundaries

- The preview has no expires_at. The five-minute period starts with confirmation. Confirmation expiry can be shown during placement or recovery. The backend remains authoritative after lock waits.
- The cart and preview identify the restaurant by ID. Checkout displays this reference, supplied dish names and decimal totals. There is no payment processor or verified paid state.
- No lookup by confirmation exists. Read-only recovery examines the latest 20 owner summaries and candidate details. Missing or unavailable results cannot prove failure. The original confirmation can resolve to an existing order under server idempotency. A reload, logout or Commerce expiry removes the browser’s correlation context. Inspect existing orders through an authorized channel before repeating an uncertain purchase. Phase 6.11 provides history and tracking for manual inspection.
- Existing fresh-database Alembic revisions attempt to remove ck_dish_spice_level twice. The disposable test used the documented isolated bootstrap. No production or development schema was changed. Deployment requires the confirmed enum revision f37c9927a481.

## Phase 6.11 order verification and remaining risks

- **Deployment blocker** — historical revisions 87bc6c7d3e41 and d8838e4353e1 both drop ck_dish_spice_level. A clean Alembic upgrade still fails. The isolated regression bootstrap restores the constraint temporarily after bb02b2b019af to reach f37c9927a481. This does not establish deployability. Resolve migration history separately and verify a clean upgrade before deployment.
- Commerce exposes no cancellation route and MCP registers no cancellation tool. CANCELLED is displayable. The simulator cannot produce it. No refunds, payment processing, GPS or live courier data are available.
- The simulator module defines update_order_status twice. The later definition wins and separates catch-up timestamps by microseconds. The live cycle recorded each milestone once. Separate status and history reads may straddle a transition. Invalid snapshots leave the last known UI intact.
- Catalog names may change. Offset pagination can shift during new placements. Refresh history to resynchronize. There is still no direct confirmation lookup. Live recovery verified one placement after a dropped response, with no replay.
