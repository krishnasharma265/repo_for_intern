# Credentials and identity

[Registration and login](../backend/routes/auth.py) normalize the email and use pwdlib's recommended password hashing with Argon2 support. The password hash stays in Commerce. Login checks the password. Protected Commerce requests separately check the active account. The React client requests both targets and checks that the subjects match. Browser claims help schedule expiration. Servers perform signature validation.

| Credential | Obtained from | Accepted by | Lifetime in the supplied configuration |
|---|---|---|---|
| Direct Commerce JWT | POST /auth/login?target=commerce | Commerce customer routes including approval | 1,440 minutes |
| MCP JWT | POST /auth/login?target=mcp or evaluation endpoint | MCP transport, Genie chat and Commerce conversation routes | 15 minutes |
| External OAuth access token | OAuth code exchange | MCP after verification | 1 hour |
| Delegated Commerce JWT | Server-to-server token exchange | Scoped Commerce routes excluding approval | Up to 120 seconds for JWT subjects or 60 for OAuth, bounded by subject expiry |

[Commerce](../backend/services/auth_service.py) signs HS256 JWTs using the shared secret. Claims include sub, iss, aud, iat, exp, type and space-delimited scope. Default issuer is twiggy-auth. Separate twiggy-commerce and twiggy-mcp audiences prevent reuse across services. The default access scopes are restaurants:read, menus:read, cart:read, cart:write, checkout:prepare, orders:create, orders:read, orders:cancel, profile:read and profile:write. A scope alone cannot approve an order.

## External OAuth

1. The resource publishes `/.well-known/oauth-protected-resource/mcp`. The issuer publishes `/.well-known/oauth-authorization-server`. Verify the exact issuer and resource URL, including path.
2. Identify the client or register at `/register` with its real redirect URI. The client sends state, resource, scopes and an S256 PKCE challenge to `/authorize`.
3. The browser visits `/consent`. The server binds the transaction to a cookie, checks the request origin and CSRF token at `/confirm` and verifies the account with Commerce. **OAuth /confirm and Commerce /cart/confirm are different operations.**
4. Check callback state and exchange the code and verifier at `/token`. The code lasts five minutes. The provider supports refresh_token with a configured 14-day refresh lifetime and `/revoke`. Keep refresh credentials inside the client. Reauthorize after expiry or revocation.
5. The [MCP verifier](../mcp_server/app/auth/token_verifier.py) checks JWTs locally or uses OAuth verification. The internal `POST /internal/token/verify` requires the shared internal key. A mapped user ID, grant and client connect the OAuth identity to Commerce.

The [scope mapping](../mcp_server/app/auth/permissions.py) requires mcp:tools for restaurant, menu and cart reads. mcp:ordering adds cart changes, preview, order creation and reads, and profile read. mcp:cancellation adds cancellation. A base-scope client cannot read the saved profile or place orders. Filtering dishes by max_eta_minutes needs both menus:read and profile:read because it uses the saved delivery location.

## Delegation

The [MCP exchange helper](../mcp_server/app/auth/token_exchange.py) sends the subject token and the requested operation scopes with a service-only secret. Commerce verifies the subject, checks the requested permission against the grant and resolves the active user. Delegated tokens include act and auth_type. The approval dependency rejects either marker. Orders and sessions are filtered by owner. A foreign confirmation cannot be used even if its UUID is known.

## Evaluation users

[POST /api/eval/token](../backend/routes/eval.py) returns 404 when disabled. When enabled it is unauthenticated and creates a fresh user marked is_eval_user with a random password, a profile and the usual MCP JWT. It does not create a direct login session or disclose the password. The token cannot approve checkout. Do not expose this account factory to the public. Use [the isolated probe](EVALUATION.md#token-and-discovery-probe).
