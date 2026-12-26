import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { intercept, now, user, signIn } from "./authFixture";
import { controlledStream, start, finish, frame } from "./streamFixture";
import type { Restaurant, Dish } from "../src/types/catalog";

const restaurants = (
  JSON.parse(
    readFileSync("../dataset/restaurants.json", "utf8"),
  ) as Restaurant[]
)
  .filter((r) => r.city === "Pune" && r.is_open)
  .sort((a, b) => Number(b.rating) - Number(a.rating))
  .map((r) => ({ ...r, rating: Number(r.rating).toFixed(1) }));
const dishes = (
  JSON.parse(readFileSync("../dataset/dishes.json", "utf8")) as Dish[]
)
  .filter((d) => d.restaurant_id === restaurants[0]!.id)
  .sort((a, b) => Number(b.rating) - Number(a.rating))
  .map((d) => ({
    ...d,
    price: Number(d.price).toFixed(2),
    rating: Number(d.rating).toFixed(1),
  }));
for (const width of [1440, 900, 390, 320]) {
  test("@catalog browse during chat " + width, async ({ page }) => {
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
    let requests = 0;
    let broken = true;
    await page.route(/\/api\/commerce\/(restaurants|dishes)/, (route) => {
      requests++;
      const url = new URL(route.request().url());
      const path = url.pathname;
      const offset = Number(url.searchParams.get("offset"));
      const limit = 12;
      const list = path.endsWith("restaurants") ? restaurants : dishes;
      if (path.endsWith("restaurants") && broken) {
        broken = false;
        return route.fulfill({ json: { detail: "private failure" } });
      }
      if (path.endsWith("/" + restaurants[0]!.id))
        return route.fulfill({ json: restaurants[0] });
      if (path.endsWith("/" + dishes[0]!.id))
        return route.fulfill({ json: dishes[0] });
      const rows = url.searchParams.has("query") ? [] : list;
      return route.fulfill({
        json: {
          limit,
          offset,
          total: rows.length,
          [list === restaurants ? "restaurants" : "dishes"]: rows.slice(
            offset,
            offset + limit,
          ),
        },
      });
    });
    await controlledStream(page);
    await page.goto("/");
    await signIn(page, user.email, randomUUID());
    const btn = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const input = page.getByLabel("Message Genie");
    await input.fill("Find food");
    await input.press("Enter");
    await btn("Stop generation").waitFor();
    const tool = { tool_name: "search_restaurants", tool_call_id: "discovery" };
    await page.evaluate(
      (v) => window.pushFrame(v),
      start +
        frame("tool.started", tool) +
        frame("tool.completed", { ...tool, success: true, duration_ms: 12 }),
    );
    await expect(page.getByText("Find food", { exact: true })).toBeVisible();
    expect(requests).toBe(0);
    await btn("Browse food").click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Couldn’t load" }),
    ).toBeVisible();
    await btn("Try again").click();
    const catalog = page.getByRole("region", { name: "Food catalog" });
    const panel = catalog.locator(".food-browser");
    const notice = catalog
      .getByRole("status")
      .filter({ hasText: "Cart edits pause" });
    await expect(notice).toBeVisible();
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
          path: "artifacts/phase-6.8/" + name + ".png",
          caret: "hide",
          animations: "disabled",
        });
    };
    const menu = btn("View menu at " + restaurants[0]!.name);
    await menu.waitFor();
    await expect(panel).toContainText("Separate from Genie");
    await shot("restaurants");
    await menu.press("Enter");
    const dish = btn("View details for " + dishes[0]!.name).first();
    await dish.waitFor();
    await shot("details");
    await panel.evaluate(
      (el) =>
        (el.scrollTop =
          el.querySelector("h2")!.getBoundingClientRect().top -
          el.getBoundingClientRect().top),
    );
    const banner = (await notice.boundingBox())!;
    expect(banner.y + banner.height).toBeLessThanOrEqual(
      (await panel.boundingBox())!.y,
    );
    await shot(width === 390 ? "mobile" : "menu");
    await dish.click();
    await expect(
      panel.getByRole("heading", { name: "Dish details" }),
    ).toBeVisible();
    await btn("Browse restaurant menu").waitFor();
    await btn("Back to menu").click();
    await btn("Back to results").click();
    await btn("Dishes").click();
    await dish.waitFor();
    await shot("dishes");
    await panel.getByRole("searchbox").fill("NoSuchDish");
    await btn("Search").click();
    await expect(panel.getByText(/No dishes found/)).toBeVisible();
    await shot("empty");
    await page.evaluate(
      (v) => window.pushFrame(v),
      finish("Chat stayed active"),
    );
    await btn("Back to chat").click();
    await expect(page.getByText("Chat stayed active")).toBeVisible();
    if (width === 1440) {
      await btn("Browse food").click();
      await menu.waitFor();
      await page.getByRole("link", { name: "New chat" }).click();
      await expect(panel).toHaveCount(0);
      await expect(input).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
}
