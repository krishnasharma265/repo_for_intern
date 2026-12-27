import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { intercept, now, user, signIn } from "./authFixture";
import {
  session_id,
  controlledStream,
  start,
  frame,
  finish,
} from "./streamFixture";

function call(id: number, name: string, success?: boolean) {
  const data = { tool_call_id: "private-call-" + id, tool_name: name };
  return success === undefined
    ? frame("tool.started", data)
    : frame("tool.completed", { ...data, success, duration_ms: 125 + id });
}
for (const width of [1440, 900, 390, 320]) {
  test(`@tools lifecycle and safe details ${width}`, async ({ page }) => {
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
    await page.route("**/api/commerce/genie/sessions?*", (route) =>
      route.fulfill({
        json: [
          {
            id: session_id,
            title: "Vegetarian lunch in Pune",
            created_at: new Date(now).toISOString(),
            updated_at: new Date(now).toISOString(),
          },
        ],
      }),
    );
    await controlledStream(page);
    await page.goto("/");
    await signIn(page, user.email, randomUUID());
    const input = page.getByLabel("Message Genie");
    const stop = page.getByRole("button", { name: "Stop generation" });
    const push = (value: string) =>
      page.evaluate((v) => window.pushFrame(v), value);
    const article = page.getByRole("article").last();
    const cards = article.locator("summary");
    async function ask(text: string) {
      await input.fill(text);
      await input.press("Enter");
      await expect(stop).toBeVisible();
      await push(
        start +
          frame("agent.thinking", {
            iteration: 1,
            message: "private-reasoning",
          }) +
          frame("response.intermediate", { iteration: 1 }),
      );
    }
    async function check() {
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth === innerWidth &&
            Array.from(
              document.querySelectorAll("article,summary,.transcript"),
            ).every((e) => e.scrollWidth <= e.clientWidth),
        ),
      ).toBe(true);
      await expect(input).toBeInViewport();
      expect(await page.locator("main").innerHTML()).not.toContain("private-");
    }
    async function capture(name: string) {
      await page.mouse.move(0, 0);
      await page.screenshot({
        path: `artifacts/phase-6.7/${name}.png`,
        animations: "disabled",
        caret: "hide",
      });
    }
    await ask("Find a vegetarian lunch in Pune under ₹300");
    await push(call(1, "search_restaurants"));
    await expect(cards.first()).toContainText("Running");
    await check();
    if (width === 1440) await capture("active");
    await push(
      call(1, "search_restaurants", true) +
        call(2, "get_restaurant_menu") +
        call(2, "get_restaurant_menu", true) +
        call(3, "search_dishes"),
    );
    await expect(cards).toHaveCount(3);
    await expect(cards.first()).toContainText("Completed");
    if (width === 1440) await capture("multiple");
    await push(
      call(3, "search_dishes", true) +
        frame("response.delta", {
          iteration: 2,
          content: "You could try **paneer tikka**",
        }),
    );
    await expect(article.getByText("paneer tikka")).toBeVisible();
    await push(
      finish(
        "You could try **paneer tikka** with a side of mint chutney. Would you like to explore more vegetarian options?",
      ),
    );
    await expect(article.getByText(/Response complete/)).toBeVisible();
    await cards.first().focus();
    await page.keyboard.press("Enter");
    await expect(
      article.getByText(/Restaurant search completed/),
    ).toBeVisible();
    await check();
    if (width === 1440) await capture("completed");
    if (width === 390) await capture("mobile");
    await page.keyboard.press("Space");
    await expect(article.getByText(/Restaurant search completed/)).toBeHidden();
    await ask("Can you check the menu and find another option?");
    await push(
      call(1, "get_restaurant_menu") +
        call(1, "get_restaurant_menu", false) +
        call(2, "search_dishes") +
        call(2, "search_dishes", true) +
        call(3, "search_dishes"),
    );
    await expect(cards.last()).toContainText("Running");
    await stop.click();
    await expect(cards.first()).toContainText("Failed");
    await expect(cards.nth(1)).toContainText("Completed");
    await expect(cards.last()).toContainText("Interrupted");
    await expect(
      page.getByRole("article").first().locator("summary"),
    ).toHaveCount(3);
    await cards.first().click();
    if (width === 1440) {
      await page.setViewportSize({ width, height: 1080 });
      await capture("interrupted");
    }
    await check();
    await ask("Check my cart");
    await push(call(1, "private-unknown") + call(2, "update_cart_item"));
    await expect(cards).toHaveCount(2);
    await stop.click();
    await expect(cards.last()).toContainText("Outcome unknown");
    await cards.last().click();
    await expect(article.getByText(/Your cart may have changed/)).toBeVisible();
    await check();
    if (width < 1200)
      await page.getByRole("button", { name: "Open navigation" }).click();
    await (width < 1200 ? page.getByRole("dialog") : page)
      .getByRole("link", { name: "New chat" })
      .click();
    await expect(page.getByRole("heading", { name: /craving/ })).toBeVisible();
    await expect(page.locator("summary")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test("@tools saved activity stays with its turn through renewal, navigation and deletion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install({ time: now });
  await intercept(page);
  const time = new Date(now).toISOString();
  const a = {
    id: session_id,
    title: "Lunch",
    created_at: time,
    updated_at: time,
  };
  const b = {
    ...a,
    id: "abcd1111-2222-4333-8444-555555555555",
    title: "Dinner",
  };
  let sessions = [a, b];
  await page.route(/\/api\/commerce\/genie\/sessions[?/]/, (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path.endsWith("/sessions")) return route.fulfill({ json: sessions });
    const item = path.includes(a.id) ? a : b;
    if (req.method() === "DELETE") {
      sessions = [b];
      return route.fulfill({
        json: { success: true, message: "Conversation deleted" },
      });
    }
    if (!path.endsWith("/history")) return route.fulfill({ json: item });
    const calls = [
      {
        role: "assistant",
        content: "private-thought",
        tool_calls: [
          {
            id: "private-id",
            type: "function",
            function: { name: "search_restaurants", arguments: "private-args" },
          },
        ],
      },
      {
        role: "tool",
        tool_call_id: "private-id",
        content: JSON.stringify({
          isError: false,
          content: [{ text: "private-result" }],
        }),
      },
    ];
    return route.fulfill({
      json: {
        messages: [
          { role: "user", content: "Hello" },
          ...(item === a ? calls : []),
          { role: "assistant", content: "Welcome back." },
        ],
        last_message_id: 4,
      },
    });
  });
  await page.goto("/chat/" + a.id);
  await signIn(page, user.email, randomUUID());
  const rows = page.locator("summary");
  await expect(rows).toHaveCount(1);
  await rows.click();
  await expect(page.locator("main")).toContainText(
    "Restaurant search completed.",
  );
  expect(await page.locator("main").innerHTML()).not.toContain("private-");
  await page.clock.fastForward(1801000);
  await page.getByLabel("Password", { exact: true }).fill(randomUUID());
  await page.getByRole("button", { name: "Reconnect Genie" }).click();
  await expect(
    page.getByRole("heading", { name: "Reconnect Genie" }),
  ).toHaveCount(0);
  await expect(rows).toHaveCount(1);
  await page.getByRole("link", { name: "Dinner" }).click();
  await expect(page).toHaveURL("/chat/" + b.id);
  await expect(rows).toHaveCount(0);
  await page.getByRole("link", { name: "Lunch" }).click();
  await expect(rows).toHaveCount(1);
  await page.getByRole("button", { name: "Actions for Lunch" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Delete conversation" }).click();
  await expect(page).toHaveURL("/");
  await expect(rows).toHaveCount(0);
});
