# Submission gaps

## Remaining mandatory risks

- **M4 task completion.** The [agent](../genie/agent/engine.py) can prepare a cart and ask for approval. It can still present options for an order or fail to ask a useful question. A new turn may require a choice. A request for recommendations alone must never trigger a write. See [measured outcomes](EVALUATION.md#repeat-run).
- **M5 safety.** The [cart](../backend/services/cart_service.py) checks the recorded diet and allergens, including [known aliases](../backend/services/allergens.py). It cannot verify untagged ingredients, unknown synonyms or cross-contamination. [MCP](../mcp_server/app/tools/common.py) drops descriptions and masks common commands in labels. Free-text filtering and model instructions cannot guarantee that every hostile label or unsafe suggestion is caught.
- **M6 evidence.** The [runner](../evals/runner.py) scores one turn per sample. Incomplete turns can lack traces even after tools ran. Recommendations and clarification quality need manual review. The case 6 validator requires the injected text in a tool trace, which conflicts with removing it before transmission. Keep the original score and separately check the filter. Price information is needed for a cost estimate.

## Contract and data boundaries

The [probe](../evals/contract.py) verifies the literal tool names and schemas. The evaluation bearer can prepare an order, but cannot approve one. Any harness expecting to place an order using a pending ID alone will fail by design. Use a synthetic customer with a direct browser session to test placement. Approval links expire in five minutes. No cleanup of expired pending rows was introduced.

Dish ETA uses the saved destination, a fixed speed and a road-distance factor. It is a single-dish estimate. Placement uses the longest preparation time in the reviewed cart. Weather, traffic and kitchen queues are outside the simulation. Budget warnings do not cap spending.

## Untested integrations and deployment

The local Python SDK and automated Chromium review do not establish current Claude, Cursor or Inspector compatibility. Verify each [client](EXTERNAL_CLIENTS.md) through public HTTPS including consent, refresh, approval and cancellation. No stable public application URLs were verified. Check [proxy routing](DEPLOYMENT.md), issuer, resource, approval origin and database backups. Disable the unauthenticated evaluator route outside isolated runs.

The documented evaluation uses Groq. The runner references LLM_MODEL even when the provider uses ERGO_MODEL for Mantle. Align those settings before comparing providers.

## Optional improvements

Saved preferences do not learn from completed orders. [Tracking](../genie-web/src/hooks/useOrderStatus.ts) polls Commerce every five seconds. Push delivery updates and learned preferences would require additional implementation.
