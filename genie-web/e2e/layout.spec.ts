import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { now, user, signIn, intercept } from "./authFixture";

for (const [width, height] of [
  [1440, 900],
  [1280, 720],
  [1024, 768],
  [768, 1024],
  [390, 844],
  [320, 568],
] as const) {
  test(`@layout ${width}x${height}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.setViewportSize({ width, height });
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
    await page.goto("/");
    await signIn(page, user.email, randomUUID());
    await expect(page.getByRole("link", { name: "Pune" })).toBeVisible();
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const cart = page.getByLabel("Shopping cart");
    const input = page.getByLabel("Message Genie");
    await expect(page.getByRole("navigation")).toHaveCount(
      width >= 768 ? 1 : 0,
    );
    await expect(cart).toHaveCount(width >= 1200 ? 1 : 0);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(document.images, (i) => i.decode()));
    });
    expect(
      await page.evaluate(() =>
        Math.max(
          document.documentElement.scrollWidth,
          ...Array.from(
            document.querySelectorAll(".transcript,.workspace,.app-header"),
            (e) => e.scrollWidth - e.clientWidth + innerWidth,
          ),
        ),
      ),
    ).toBe(width);
    await expect(input).toBeInViewport({ ratio: 1 });
    expect((await input.boundingBox())!.y).toBeGreaterThan(height - 130);
    await page.mouse.move(0, 0);
    await page.screenshot({
      path: `artifacts/phase-6.4/layout-${width}x${height}.png`,
    });
    if (width >= 1200) {
      await button("Collapse sidebar").click();
      await expect(page.getByText("Chat history")).toBeHidden();
      await expect(cart).toBeVisible();
      await button("Expand sidebar").click();
      await expect(page.getByText("Chat history")).toBeVisible();
    } else {
      for (const name of ["Open navigation", "Open cart"]) {
        const trigger = button(name);
        await trigger.focus();
        await page.keyboard.press("Enter");
        const dialog = page.getByRole("dialog");
        await expect(
          dialog.getByRole("button", { name: /Close/ }),
        ).toBeFocused();
        if (name === "Open navigation") {
          await page.keyboard.press("Tab");
          await expect(
            dialog.getByRole("link", { name: "New chat" }),
          ).toBeFocused();
        } else await expect(cart).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await expect(trigger).toBeFocused();
      }
    }
    await button("Find pizza near me").focus();
    await page.keyboard.press("Enter");
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("Find pizza near me");
    await input.press("Shift+Enter");
    await expect(input).toHaveValue(/\n/);
    if (width < 768) {
      await page.setViewportSize({ width, height: 310 });
      await expect(input).toBeInViewport({ ratio: 1 });
      await button("Open navigation").click();
    }
    await page.getByRole("link", { name: "My orders" }).click();
    await expect(page).toHaveURL(/\/orders$/);
    expect(errors).toEqual([]);
  });
}
