interface ConsentPageOptions {

    sessionId: string;

    csrfToken: string;

    clientName: string;

    redirectUri: string;

    scopes: readonly string[];

    error?: string;

}


function escapeHtml(value: string): string {

    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

}


const SCOPE_PERMISSIONS: Record<string, readonly string[]> = {
    "mcp:tools": [
        "Search restaurants",
        "Browse menus",
        "View your current cart"
    ],
    "mcp:ordering": [
        "Add, update and remove cart items",
        "Clear your cart",
        "Read your delivery profile",
        "Preview checkout",
        "Place explicitly confirmed orders",
        "View and track your orders"
    ],
    "mcp:cancellation": [
        "Cancel eligible orders"
    ]
};

function renderPermissions(scopes: readonly string[]): string {
    const permissions = new Set<string>();
    for (const scope of scopes) {
        if (!Object.prototype.hasOwnProperty.call(SCOPE_PERMISSIONS, scope)) continue;
        for (const permission of SCOPE_PERMISSIONS[scope]) {
            permissions.add(permission);
        }
    }
    return Array.from(permissions)
        .map(permission => `<li>${escapeHtml(permission)}</li>`)
        .join("");
}

export function renderConsentPage(
    options: ConsentPageOptions
): string {

    return `
<!DOCTYPE html>
<html lang="en">

<head>

    <meta charset="UTF-8">

    <meta
        name="viewport"
        content="width=device-width, initial-scale=1.0"
    >

    <title>Connect to Twiggy</title>

    <style>

        * {
            box-sizing: border-box;
        }

        body {
            margin: 0;
            min-height: 100vh;
            display: flex;
            justify-content: center;
            align-items: center;
            background: #f8f9fb;
            font-family: Arial, sans-serif;
            color: #202124;
        }

        .card {
            width: 440px;
            max-width: 94%;
            background: white;
            padding: 32px;
            border-radius: 18px;
            box-shadow: 0 8px 40px #00000012;
        }

        .brand {
            color: #fc8019;
            font-size: 30px;
            font-weight: bold;
        }

        .permissions {
            background: #f7f7f7;
            padding: 16px;
            border-radius: 10px;
            margin: 20px 0;
        }

        .destination {
            overflow-wrap: anywhere;
            font-size: 12px;
        }

        input {
            width: 100%;
            padding: 13px;
            margin: 8px 0 16px;
            border: 1px solid #ddd;
            border-radius: 8px;
        }

        button {
            width: 100%;
            padding: 13px;
            border: none;
            border-radius: 8px;
            cursor: pointer;
            font-weight: bold;
            margin-top: 10px;
        }

        .approve {
            background: #fc8019;
            color: white;
        }

        .deny {
            background: #eeeeee;
            color: #333;
        }

        .error {
            color: #b91c1c;
        }

    </style>

</head>

<body>

    <main class="card">

        <div class="brand">Twiggy</div>

        <h2>Connect your account</h2>

        <p>
            <strong>
                ${escapeHtml(options.clientName)}
            </strong>
            is requesting access to your Twiggy account.
        </p>

        <p class="destination">
            Callback:
            ${escapeHtml(options.redirectUri)}
        </p>

        <p>
            Only approve applications you recognize and trust.
            Application names may be self-reported.
        </p>

        <div class="permissions">

            <strong>Requested permissions</strong>

            <ul>
                ${renderPermissions(options.scopes)}
            </ul>

            ${options.scopes.includes("mcp:ordering")
                ? `<p>Placing an order requires separate checkout confirmation.</p>`
                : ""}

        </div>

        ${
            options.error
                ? `<p class="error">
                    ${escapeHtml(options.error)}
                   </p>`
                : ""
        }

        <form action="/confirm" method="POST">

            <input
                type="hidden"
                name="session_id"
                value="${escapeHtml(options.sessionId)}"
            >

            <input
                type="hidden"
                name="csrf_token"
                value="${escapeHtml(options.csrfToken)}"
            >

            <label>Email address</label>

            <input
                type="email"
                name="email"
                autocomplete="username"
                required
            >

            <label>Password</label>

            <input
                type="password"
                name="password"
                autocomplete="current-password"
                required
            >

            <button
                class="approve"
                type="submit"
                name="decision"
                value="approve"
            >
                Sign in and authorize
            </button>

            <button
                class="deny"
                type="submit"
                name="decision"
                value="deny"
                formnovalidate
            >
                Deny access
            </button>

        </form>

    </main>

</body>

</html>
`;

}