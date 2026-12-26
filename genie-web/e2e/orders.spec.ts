import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { intercept, now, signIn, user } from "./authFixture";
import { checkoutData } from "../src/tests/checkoutFixtures";

for (const width of [1440, 900, 390, 320]) {
  test("@orders checkout, history and tracking " + width, async ({ page }) => {
    const f = checkoutData(user.id);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.setViewportSize({
      width,
      height: width === 320 ? 568 : width === 390 ? 844 : 900,
    });
    await page.clock.install({ time: now });
    await intercept(page, f.profile);
    let placed = false,
      posts = 0,
      confirms = 0,
      polls = 0;
    const steps = [
      "PLACED",
      "ACCEPTED",
      "PREPARING",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
    ];
    const time = (n: number) =>
      new Date(now - 120000 + [0, 10, 25, 60, 120][n]! * 1000).toISOString();
    const order = { ...f.order, created_at: time(0) };
    const older = Array.from({ length: 2 }, (_, i) => ({
      ...f.list.orders[0],
      id: randomUUID(),
      created_at: new Date(now - (i + 1) * 86400000).toISOString(),
      status: i ? "CANCELLED" : "DELIVERED",
    }));
    await page.route("**/api/commerce/cart**", (route) => {
      const path = route.request().url();
      if (path.endsWith("/checkout")) return route.fulfill({ json: f.preview });
      if (path.endsWith("/confirm")) {
        confirms++;
        return route.fulfill({
          json: {
            ...f.confirmation,
            expires_at: new Date(now + 300000).toISOString(),
          },
        });
      }
      return route.fulfill({ json: placed ? f.empty : f.cart });
    });
    await page.route("**/api/commerce/restaurants/R1", (r) =>
      r.fulfill({
        json: {
          id: "R1",
          name: "Garden Kitchen",
          city: "Pune",
          description: "Test",
          lat: 18,
          lng: 73,
          is_open: true,
          cuisine: "Indian",
          price_band: 1,
          rating: "4.5",
          open_hours: "10-22",
        },
      }),
    );
    await page.route("**/api/commerce/orders**", (r) => {
      const url = new URL(r.request().url());
      if (r.request().method() === "POST") {
        posts++;
        placed = true;
        return r.fulfill({ json: order });
      }
      if (url.pathname.endsWith("/status")) {
        const index = Math.min(polls++, 4);
        return r.fulfill({
          json: {
            order_id: order.id,
            status: steps[index],
            eta_minutes: 35,
            history: steps.slice(0, index + 1).map((status, i) => ({
              status,
              created_at: time(i),
              message: null,
            })),
          },
        });
      }
      if (url.pathname.endsWith("/orders"))
        return r.fulfill({
          json: placed
            ? {
                ...f.list,
                total: 3,
                orders: [
                  {
                    ...f.list.orders[0],
                    created_at: time(0),
                    status: steps[Math.max(0, polls - 1)] ?? "DELIVERED",
                  },
                  ...older,
                ],
              }
            : { ...f.list, total: 0, orders: [] },
        });
      return r.fulfill({ json: order });
    });
    const btn = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const link = (name: string) =>
      page.getByRole("link", { name, exact: true });
    const view = page.locator(".orders-view");
    const shot = async (name: string) => {
      expect(
        await view.evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth &&
            document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      if (width === 1440 || (width === 390 && name.startsWith("mobile")))
        await page.screenshot({
          path: "artifacts/phase-6.11/" + name + ".png",
          caret: "hide",
          animations: "disabled",
        });
    };
    await page.goto("/orders");
    await signIn(page, user.email, randomUUID());
    await expect(view.getByText("No orders yet")).toBeVisible();
    await shot("empty");
    if (width < 1200) await btn("Open cart").click();
    await btn("Proceed to Checkout").click();
    await page.getByRole("checkbox").check();
    await btn("Confirm & Place Order").click();
    await expect(btn("Track Order")).toBeInViewport({ ratio: 1 });
    await expect(btn("View Orders")).toBeInViewport({ ratio: 1 });
    if (width === 1440) {
      await btn("View Orders").click();
    } else {
      await btn("Track Order").click();
      await expect(view.getByText("Garden Paneer")).toBeVisible();
      await link("All orders").click();
      polls = 0;
    }
    await expect(view.getByText("Garden Kitchen").first()).toBeVisible();
    await expect(view.getByText("Order " + order.id)).toBeVisible();
    await shot(width === 390 ? "mobile-history" : "history");
    await link("Track order").click();
    await expect(view.getByText("Current")).toBeVisible();
    await expect(view.getByText(/12 Garden Lane/)).toBeVisible();
    expect((await view.innerText()).includes(order.confirmation_id)).toBe(
      false,
    );
    await shot("details");
    for (const [i, stage] of [
      "Order accepted",
      "Preparing your food",
      "Out for delivery",
      "Delivered",
    ].entries()) {
      await page.clock.fastForward(5200);
      await expect(view.locator('[aria-current="step"]')).toContainText(stage);
      if (i === 1) await shot(width === 390 ? "mobile-tracking" : "tracking");
    }
    await shot("delivered");
    const count = polls;
    await page.clock.fastForward(60000);
    expect(polls).toBe(count);
    await page.reload();
    await signIn(page, user.email, randomUUID());
    await expect(view.locator('[aria-current="step"]')).toContainText(
      "Delivered",
    );
    expect(posts).toBe(1);
    expect(confirms).toBe(1);
    if (width === 1440) {
      await btn("Sign out").click();
      await expect(page).toHaveURL("/login");
      const other = {
        id: randomUUID(),
        name: "Other Customer",
        email: "other@example.com",
      };
      await intercept(page, { ...f.profile, user_id: other.id }, other);
      await page.route("**/api/commerce/orders**", (r) =>
        r.fulfill({ json: { ...f.list, total: 0, orders: [] } }),
      );
      await signIn(page, other.email, randomUUID());
      await link("My orders").click();
      await expect(view.getByText("No orders yet")).toBeVisible();
      expect((await view.innerText()).includes(order.id)).toBe(false);
    }
    expect(errors).toEqual([]);
  });
}
