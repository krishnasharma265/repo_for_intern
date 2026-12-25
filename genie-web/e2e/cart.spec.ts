import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { intercept, now, user, signIn } from "./authFixture";
import { controlledStream, start, finish, frame } from "./streamFixture";

const dish = {
  id: "D1",
  name: "Garden Paneer",
  restaurant_id: "R1",
  veg_type: "veg",
  price: "180.00",
  jain_friendly: false,
  allergens: ["Milk"],
  rating: "4.5",
  prep_minutes: 15,
};
const second = {
  ...dish,
  id: "D2",
  name: "River Rice",
  restaurant_id: "R2",
  price: "350.00",
};
for (const width of [1440, 900, 390, 320]) {
  test("@cart authoritative changes " + width, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error" && !m.text().includes("409 (Conflict)"))
        errors.push(m.text());
    });
    await page.setViewportSize({
      width,
      height: width === 320 ? 568 : width === 390 ? 844 : 900,
    });
    await page.clock.install({ time: now });
    await intercept(page, {
      user_id: user.id,
      city: "Pune",
      address: "Test address",
      latitude: 18,
      longitude: 73,
      budget: "500.00",
      diet: "veg",
      allergens: [],
      updated_at: new Date(now).toISOString(),
    });
    await controlledStream(page);
    let n = 1,
      version = 2,
      reads = 0,
      writes = 0;
    const snapshot = () => ({
      id: user.id,
      user_id: user.id,
      restaurant_id: n ? "R1" : null,
      items: n
        ? [
            {
              id: user.id,
              dish_id: "D1",
              name: dish.name,
              quantity: n,
              unit_price: dish.price,
              total_price: (180 * n).toFixed(2),
            },
          ]
        : [],
      total_items: n,
      version,
      authorized_budget: null,
      budget_exceeded: n > 2,
      subtotal: (180 * n).toFixed(2),
    });
    await page.route("**/api/commerce/restaurants**", (route) =>
      route.fulfill({
        json: { restaurants: [], total: 0, limit: 12, offset: 0 },
      }),
    );
    await page.route("**/api/commerce/dishes/search**", (route) =>
      route.fulfill({
        json: { dishes: [dish, second], total: 2, limit: 12, offset: 0 },
      }),
    );
    await page.route("**/api/commerce/cart**", (route) => {
      const request = route.request();
      if (request.method() === "GET") reads++;
      else {
        writes++;
        if (request.method() === "POST") {
          if (request.postDataJSON().dish_id === "D2")
            return route.fulfill({
              status: 409,
              json: {
                detail: {
                  message: "Cart contains items from another restaurant",
                  current_restaurant_id: "R1",
                  requested_restaurant_id: "R2",
                },
              },
            });
          n++;
        } else if (request.method() === "PATCH")
          n = request.postDataJSON().quantity;
        else n = 0;
        version++;
      }
      return route.fulfill({ json: snapshot() });
    });
    await page.goto("/");
    await signIn(page, user.email, randomUUID());
    const btn = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const panel = page.getByLabel("Shopping cart");
    const quantity = async (value: number) =>
      expect(
        panel.getByText(value + " item" + (value === 1 ? "" : "s"), {
          exact: true,
        }),
      ).toBeVisible();
    const shot = async (name: string) => {
      expect(
        await panel.evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth &&
            document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      if (width === 1440 || (width === 390 && name === "mobile"))
        await page.screenshot({
          path: "artifacts/phase-6.9/" + name + ".png",
          caret: "hide",
          animations: "disabled",
        });
    };
    if (width < 1200) await btn("Open cart").click();
    await quantity(1);
    await expect(btn("Decrease Garden Paneer")).toBeDisabled();
    await shot(width === 390 ? "mobile" : "desktop");
    await btn("Increase Garden Paneer").click();
    await quantity(2);
    await shot("quantity");
    await btn("Decrease Garden Paneer").click();
    await quantity(1);
    await btn("Remove Garden Paneer").click();
    await quantity(0);
    await shot("empty");
    if (width < 1200) {
      await btn("Close your cart").click();
      await expect(btn("Open cart")).toBeFocused();
    }
    await btn("Browse food").click();
    await btn("Dishes").click();
    const add = (name: string) =>
      page
        .getByRole("article")
        .filter({ hasText: name })
        .getByRole("button", { name: "Add", exact: true });
    await add(dish.name).click();
    await expect(
      page.getByLabel("Food catalog").getByText("Added to cart."),
    ).toBeVisible();
    if (width >= 1200) await shot("catalog");
    await add(second.name).click();
    await expect(
      page.getByLabel("Food catalog").getByText(/another restaurant/),
    ).toBeVisible();
    expect(n).toBe(1);
    if (width >= 1200) await shot("conflict");
    await btn("Back to chat").click();
    if (width < 1200) await btn("Open cart").click();
    await btn("Clear cart").click();
    expect(n).toBe(1);
    await btn("Yes, clear cart").click();
    await quantity(0);
    if (width < 1200) await btn("Close your cart").click();
    const input = page.getByLabel("Message Genie");
    const push = (v: string) =>
      page.evaluate((value) => window.pushFrame(value), v);
    await input.fill("Add Garden Paneer");
    await input.press("Enter");
    await btn("Stop generation").waitFor();
    const tool = { tool_name: "add_cart_item", tool_call_id: "change" };
    await push(start + frame("tool.started", tool));
    n = 1;
    version++;
    const update = frame("cart.updated", {
      source: tool.tool_name,
      success: true,
      refresh_required: false,
      cart: snapshot(),
    });
    await push(
      frame("tool.completed", { ...tool, success: true, duration_ms: 40 }) +
        update +
        update,
    );
    if (width < 1200) await btn("Open cart").click();
    await quantity(1);
    await expect(btn("Increase Garden Paneer")).toBeDisabled();
    await shot("genie");
    if (width < 1200) await btn("Close your cart").click();
    await push(finish("Added."));
    await expect(btn("Stop generation")).toHaveCount(0);
    await input.fill("Increase quantity");
    await input.press("Enter");
    await btn("Stop generation").waitFor();
    await push(
      start + frame("tool.started", { ...tool, tool_name: "update_cart_item" }),
    );
    const previous = reads;
    n = 2;
    version++;
    await btn("Stop generation").click();
    await expect.poll(() => reads).toBeGreaterThan(previous);
    await page.clock.fastForward(1700);
    await expect.poll(() => reads).toBeGreaterThan(previous + 1);
    if (width < 1200) await btn("Open cart").click();
    await quantity(2);
    await expect(btn("Increase Garden Paneer")).toBeEnabled();
    expect(writes).toBe(6);
    expect(errors).toEqual([]);
    if (width === 1440) {
      await btn("Sign out").click();
      await expect(page).toHaveURL("/login");
      const other = {
        name: "Other Customer",
        id: randomUUID(),
        email: "other@example.com",
      };
      await intercept(page, null, other);
      await signIn(page, other.email, randomUUID());
      await quantity(0);
      await expect(panel.getByText(dish.name)).toHaveCount(0);
    }
  });
}
