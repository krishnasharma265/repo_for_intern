import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { intercept, now, user, signIn } from "./authFixture";

import {
  session_id,
  controlledStream,
  start,
  delta,
  finish,
} from "./streamFixture";
for (const width of [1440, 390]) {
  test(`@stream progressive chat, cancellation, recovery and renewal ${width}`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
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
    await page.route("**/api/commerce/restaurants/locations/cities", (route) =>
      route.fulfill({ json: ["Pune"] }),
    );
    await controlledStream(page);
    await page.goto("/");
    await signIn(page, user.email, randomUUID());
    const input = page.getByLabel("Message Genie");
    const send = page.getByRole("button", { name: "Send message" });
    const stop = page.getByRole("button", { name: "Stop generation" });
    const push = (text: string) =>
      page.evaluate((s) => window.pushFrame(s), text);
    async function capture(name: string) {
      await page.mouse.move(0, 0);
      await page.screenshot({
        path: `artifacts/phase-6.5/${name}.png`,
        animations: "disabled",
        caret: "hide",
      });
    }
    await expect(send).toBeDisabled();
    await input.fill("Help me choose a vegetarian dinner");
    await input.press("Enter");
    await expect(stop).toBeVisible();
    const intro =
      "Here are two ideas for dinner:\n\n- **Light and fresh** — a grilled paneer wrap with mint chutney.\n- **Warm and filling** — dal tadka with steamed rice.";
    await push(start + delta(intro));
    await expect(page.getByText("Light and fresh")).toBeVisible();
    await expect(page).toHaveURL("/chat/" + session_id);
    await expect(page.getByText("Generating response…")).toBeVisible();
    if (width === 1440) await capture("streaming");
    await push(finish(intro + "\n\nWhich sounds better tonight?"));
    await expect(page.getByText(/Response complete/)).toHaveCount(1);
    if (width === 1440) await capture("completed");
    await input.fill("Something light. What goes well with the wrap?");
    await send.click();
    await expect(stop).toBeVisible();
    const reply =
      "Try **cucumber raita** for a cool side, or a small kachumber salad for crunch.";
    await push(start + delta(reply) + finish(reply));
    await expect(page.getByText(/Response complete/)).toHaveCount(2);
    await capture(width === 390 ? "mobile" : "conversation");
    expect(await page.evaluate(() => window.chatBodies)).toEqual([
      { message: "Help me choose a vegetarian dinner" },
      { session_id, message: "Something light. What goes well with the wrap?" },
    ]);
    await input.fill("More ideas");
    await send.click();
    await expect(stop).toBeVisible();
    await push(start + delta("Another option"));
    await expect(page.getByText("Another option")).toBeVisible();
    await stop.click();
    await expect(page.getByText("Response stopped")).toBeVisible();
    await expect(page.getByText("Another option")).toBeVisible();
    await input.fill("Next");
    await send.click();
    await expect(stop).toBeVisible();
    await push(start + "data: {\n\n");
    await expect(page.getByText("Response failed")).toBeVisible();
    await input.fill("A drink?");
    await page.clock.fastForward(1801000);
    await expect(send).toBeDisabled();
    await page.getByLabel("Password", { exact: true }).fill(randomUUID());
    await page.getByRole("button", { name: "Reconnect Genie" }).click();
    await expect(send).toBeEnabled();
    await expect(input).toHaveValue("A drink?");
    expect(await page.evaluate(() => window.chatBodies.length)).toBe(4);
    await send.click();
    await expect(stop).toBeVisible();
    await push(start + delta("x".repeat(2500)));
    const region = page.getByRole("region", { name: "Conversation" });
    await expect(region.getByText("x".repeat(2500))).toBeVisible();
    expect(await region.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(
      true,
    );
    await region.evaluate((e) => (e.scrollTop = 0));
    const down = page.getByRole("button", { name: "Scroll to bottom" });
    await expect(down).toBeVisible();
    await push(delta(" done"));
    await expect(page.getByText(/xxx done/)).toBeVisible();
    expect(await region.evaluate((e) => e.scrollTop)).toBe(0);
    await down.click();
    await push(finish("Try a mint lime cooler."));
    await expect(page.getByText(/Response complete/)).toHaveCount(3);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await input.fill("Another question");
    await send.click();
    await expect(stop).toBeVisible();
    await push(start + delta("Interrupted"));
    await page.getByRole("link", { name: "Pune" }).click();
    await expect(page).toHaveURL("/profile");
    await expect(page.getByLabel("Budget")).toBeVisible();
    await page.goBack();
    await expect(page.getByText("Response stopped")).toHaveCount(2);
    if (width === 390)
      await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("link", { name: "New chat" }).click();
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("article")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}
