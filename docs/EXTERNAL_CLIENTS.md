# Connecting an assistant

Use Streamable HTTP at `http://localhost:8001/mcp` on the Docker host. A cloud client needs a public HTTPS resource. A browser on another device also needs a reachable frontend origin. Do not publish the evaluation token endpoint.

## What was verified

The Python MCP SDK initialized a session, listed 27 tools and invoked authenticated tools using the exact evaluation contract during the submission audit. The [earlier checkout record](../PROGRESS.md) describes a loopback PKCE flow and browser approval. A new automated Chromium run verified the pending link and high-value consent. No fresh interactive Claude, Cursor or Inspector session was performed for this audit. The following are setup and acceptance instructions. Client menus can differ by version.

## Claude

1. Configure the [public origins](DEPLOYMENT.md). In Claude's connector settings add a custom remote connector with the full public MCP URL ending in `/mcp`.
2. Complete Twiggy login and OAuth consent. Request mcp:tools and mcp:ordering. Grant mcp:cancellation only if needed. A previously read-only grant may need reauthorization.
3. Start a conversation, enable the connector and ask for the current cart. Check that the account and delivery city are correct. Then follow the handoff below.

## Cursor

Add a remote entry under `mcpServers` in Cursor's MCP settings or local project configuration. The following example assumes Cursor runs on the Docker host.

```json
{"mcpServers":{"twiggy":{"url":"http://localhost:8001/mcp"}}}
```

Connect and finish the browser authorization if offered. Check that search_restaurants and preview_order are listed. If the installed version cannot complete OAuth, use the SDK probe to distinguish a client issue from a service issue. Do not commit bearer headers in project configuration.

## MCP Inspector

With Inspector available, select Streamable HTTP and enter the endpoint. Use its OAuth flow or supply a short-lived MCP bearer in the private Authorization header field as `Bearer <token>`. Connect, run initialization, list tools and call whoami and get_cart with `{}`. To test filters use search_dishes with `{"city":"Delhi","veg_type":"veg","limit":3}`. Keep Inspector local. Remove the bearer after use.

## Generic clients and automated checks

Use [the runnable Python example](EVALUATION.md#token-and-discovery-probe) for the exact token request, SDK session and discovery. An ordinary login with target=mcp also works for the transport. A target=commerce bearer is for direct HTTP requests. SDK callers should inspect is_error and parse JSON text blocks. The eight required tools return typed structured content as well.

## Completing a real approval

Ask the assistant to search, check the menu, add only the chosen dish, review the cart and call preview_order. Keep the returned pending ID private. The last path segment is a separate review reference. Verify that the link origin belongs to Twiggy. Sign in as the same owner, check the address, restaurant, lines, total and warnings, then select the required approval boxes and click **Confirm Order**. This page creates only an approval. Verify that the ID matches the preview and request place_order once. Check track_order using the returned order ID.

An evaluation account cannot use this browser handoff because its random password is unavailable. For an ordinary customer the ID expires five minutes after preview. Legacy order_preview and preview_checkout links create a new ID only upon approval. Share that ID only with the intended client. A cart or profile change can invalidate it sooner. After a lost placement response, check get_orders before taking any other action.

## Troubleshooting

- **401** Check bearer audience, expiry and resource. Do not substitute an OAuth authorization code for an access token.
- **403 or permission denied** Check grant scopes. A delegated token cannot approve checkout even with ordering permission.
- **421** Check forwarded Host and the configured resource origin. Do not turn off DNS rebinding protection.
- **No approval link or unknown tool** Restart the updated Commerce and MCP processes and refresh discovery. The required name is preview_order.
- **Login loops or missing metadata** Check issuer scheme, exact callback, public DNS, TLS, browser cookies and the well-known routes. See [OAuth flow](AUTHENTICATION.md).
