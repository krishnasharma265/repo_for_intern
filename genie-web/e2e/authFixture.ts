import type { Page } from "@playwright/test";
export const user = {
  name: "Aditi Rao",
  email: "aditi@example.com",
  id: "aaaa1111-2222-4333-8444-555555555555",
};
export const now = Date.UTC(2026, 10, 10, 12);
export async function intercept(
  page: Page,
  initialProfile: Record<string, unknown> | null = null,
  account = user,
) {
  const targets: string[] = [];
  let profile: Record<string, unknown> | null = initialProfile;
  await page.route(
    (url) => url.pathname.startsWith("/api/"),
    (route) => {
      const request = route.request();
      const { pathname, searchParams } = new URL(request.url());
      const path = pathname.replace("/api/commerce", "");
      if (path === "/auth/register" || path === "/auth/me")
        return route.fulfill({ json: account });
      if (path === "/auth/login") {
        const target = searchParams.get("target");
        if (!target) return route.abort();
        targets.push(target);
        const exp =
          now / 1000 + (target === "commerce" ? 86400 : 900 * targets.length);
        const claims = Buffer.from(
          JSON.stringify({
            sub: account.id,
            aud: "twiggy-" + target,
            type: "access",
            exp,
          }),
        ).toString("base64url");
        return route.fulfill({
          json: {
            token_type: "bearer",
            access_token: "fixture." + claims + ".test",
          },
        });
      }
      if (path === "/orders")
        return route.fulfill({
          json: { total: 0, orders: [], offset: 0, limit: 20 },
        });
      if (path === "/cart")
        return route.fulfill({
          json: {
            id: account.id,
            user_id: account.id,
            restaurant_id: null,
            version: 1,
            authorized_budget: null,
            items: [],
            total_items: 0,
            subtotal: "0.00",
            budget_exceeded: false,
          },
        });
      if (path === "/genie/sessions/") return route.fulfill({ json: [] });
      if (path === "/users/me/profile") {
        if (request.method() !== "GET")
          profile = {
            ...profile,
            ...request.postDataJSON(),
            budget: Number(request.postDataJSON().budget).toFixed(2),
            user_id: account.id,
            updated_at: new Date().toISOString(),
          };
        return route.fulfill({
          status: profile ? 200 : 404,
          json: profile ?? {},
        });
      }
      return route.abort();
    },
  );
  return targets;
}
export async function signIn(page: Page, email: string, password: string) {
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}
