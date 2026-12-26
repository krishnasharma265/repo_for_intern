import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("@foundation labeled fields, visible errors and a single pending submission", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/login");
  const email = page.getByLabel("Email address");
  const signIn = page.getByRole("button", { name: "Sign in" });
  await signIn.click();
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription(
    "Enter a valid email address.",
  );
  await expect(page.locator("#email-error")).toBeVisible();
  await expect(page.locator(".field").first()).toHaveCSS(
    "outline-width",
    "3px",
  );
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Password", { exact: true })).toBeFocused();

  let attempts = 0;
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/**", async (route) => {
    attempts++;
    await wait;
    await route.fulfill({ status: 401, json: { detail: "Unauthorized" } });
  });
  await email.fill("person@example.com");
  await page.getByLabel("Password", { exact: true }).fill(randomUUID());
  await signIn.click();
  const busy = page.getByRole("button", { name: "Please wait…" });
  try {
    await expect(busy).toBeDisabled();
    await expect(busy).toHaveAttribute("aria-busy", "true");
    await busy.evaluate((button) => (button as HTMLButtonElement).click());
    await expect.poll(() => attempts).toBe(1);
  } finally {
    release();
  }
  await expect(signIn).toBeEnabled();
  await expect(page.getByRole("alert")).toBeVisible();
  expect(attempts).toBe(1);
});

test("@foundation button, field and status contrast, compact targets and motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/login");
  // Exercise shared CSS in isolation without adding an application route.
  await page.evaluate(() => {
    const panel = document.createElement("section");
    panel.id = "samples";
    document.body.prepend(panel);
    for (const variant of [
      "primary",
      "secondary",
      "outline",
      "ghost",
      "destructive",
      "icon",
    ]) {
      const b = document.createElement("button");
      b.className = variant + "-action";
      b.textContent = variant;
      panel.append(b);
    }
    for (const tone of [
      "progress",
      "neutral",
      "success",
      "warning",
      "error",
      "info",
      "active",
      "pending",
    ]) {
      const badge = document.createElement("span");
      badge.className = "status-badge tone-" + tone;
      badge.textContent = tone;
      panel.append(badge);
    }
    const spinner = document.createElement("span");
    spinner.className = "spinner";
    panel.append(spinner);
  });
  const panel = page.locator("#samples");
  const buttons = panel.getByRole("button");
  const primary = buttons.first();
  const samples = page.locator(
    "#samples button, #samples .status-badge, .field",
  );
  async function contrast() {
    const values = await samples.evaluateAll((elements) => {
      function luminance(color: string) {
        const rgb = color.match(/\d+/g)!.slice(0, 3).map(Number);
        return (
          0.05 +
          rgb.reduce((sum, x, i) => {
            const s = x / 255;
            return (
              sum +
              [0.2126, 0.7152, 0.0722][i]! *
                (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4)
            );
          }, 0)
        );
      }
      return elements.flatMap((el) => {
        const style = getComputedStyle(el);
        let parent = el;
        while (
          getComputedStyle(parent).backgroundColor === "rgba(0, 0, 0, 0)" &&
          parent.parentElement
        )
          parent = parent.parentElement;
        const background = luminance(getComputedStyle(parent).backgroundColor);
        const ratio = (color: string) => {
          const foreground = luminance(color);
          return (
            Math.max(background, foreground) / Math.min(background, foreground)
          );
        };
        if (el.matches(".field")) {
          const placeholder = getComputedStyle(
            el.querySelector("input")!,
            "::placeholder",
          );
          return [
            { label: "input edge", ratio: ratio(style.borderTopColor), min: 3 },
            { label: "placeholder", ratio: ratio(placeholder.color), min: 4.5 },
          ];
        }
        return [{ label: el.textContent, ratio: ratio(style.color), min: 4.5 }];
      });
    });
    for (const { label, ratio, min } of values)
      expect(ratio, label ?? "").toBeGreaterThanOrEqual(min);
  }
  await expect(primary).toHaveCSS("background-color", "rgb(249, 115, 22)");
  await expect(panel.locator(".spinner")).toHaveCSS("animation-name", "none");
  for (const button of await buttons.all())
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await contrast();
  await primary.hover();
  await expect(primary).toHaveCSS("background-color", "rgb(234, 88, 12)");
  await contrast();
  await buttons.evaluateAll((items) =>
    items.forEach((item) => {
      (item as HTMLButtonElement).disabled = true;
    }),
  );
  await expect(primary).toHaveCSS("background-color", "rgb(244, 244, 245)");
  await contrast();
  await primary.evaluate((el) => el.classList.add("action-compact"));
  await expect(primary).toHaveCSS("min-height", "36px");
});

test("@foundation forced colors, keyboard focus and narrow reflow", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.setViewportSize({ width: 640, height: 900 });
  await page.goto("/login");
  await page.evaluate(() => {
    document.documentElement.style.zoom = "200%";
  });
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Email address")).toBeFocused();
  await expect(page.locator(".field").first()).toHaveCSS(
    "outline-style",
    "solid",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
