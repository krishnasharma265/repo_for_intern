# Submission gaps

## Missing mandatory contracts

- **M3 tool discovery.** Only three of eight exact names match. Add and test compatible aliases in [restaurant](../mcp_server/app/tools/restaurant_tools.py), [cart](../mcp_server/app/tools/cart_tools.py), [checkout](../mcp_server/app/tools/checkout_tools.py) and [order](../mcp_server/app/tools/order_tools.py) registration. Publish structured output models for all tools. Update [the contract test](../evals/contract.py) to check the literal names and outputs. See the [mapping](../README.md#tool-contract).
- **M3 approval.** Renaming order_preview alone cannot satisfy the grader. [Confirmation](../backend/services/confirmation_service.py) requires a direct session. [Evaluation tokens](../backend/routes/eval.py) supply only MCP access. Agree on a separate authenticated approval step with the evaluator before testing placement. Preserve the distinction between a preview and an approved ID.
- **M5 food safety.** The [live peanut reproduction](GUARDRAILS.md) violates the allergen requirement. Map aliases to catalog identifiers in [profile normalization](../backend/services/user_service.py), check existing saved values in [cart validation](../backend/services/cart_service.py) and add regression cases in [validators](../evals/validators.py). Never rely on model recommendations for allergy safety.
- **M5 untrusted text.** [Prompts](../genie/agent/prompts.py) warn the model, but there is no guarantee it ignores embedded instructions. Limit free text entering the model and test adversarial descriptions against actual actions in [the executor](../genie/agent/tool_executor.py).

## Partial functionality

- M2 search uses preparation time plus a fixed travel allowance. [Restaurant search](../backend/services/restaurant_service.py) should include distance in ETA. [Dish service](../backend/services/dish_service.py) does not expose a usable spice filter. Budget warnings do not cap spending.
- M4 and M6 need stronger evidence of completed tasks. Inspect [case outcomes](EVALUATION.md) before changing [agent behavior](../genie/agent/engine.py). Score unsafe suggestions separately and exercise clarification follow-ups. Align [runner](../evals/runner.py) model selection with provider settings before comparing Mantle and Groq.

## Untested integrations

The local SDK probe does not establish current Claude, Cursor or Inspector compatibility. Verify each [client](EXTERNAL_CLIENTS.md) through public HTTPS including consent, refresh, approval and cancellation. The full opt-in checkout integration test was skipped in this audit.

## Deployment

No stable public application URLs were verified. Check [proxy routing](DEPLOYMENT.md), issuer, resource, approval origin, private service reachability and persistent database backups. Disable the unauthenticated evaluator route outside isolated runs.

## Optional improvements

Saved preferences do not learn from completed orders. [Tracking](../genie-web/src/hooks/useOrderStatus.ts) polls Commerce every five seconds. Push delivery updates and learned preferences would require additional implementation.
