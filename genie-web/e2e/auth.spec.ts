import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

import { now, intercept, signIn, user } from "./authFixture";
async function registerAndEdit(page: Page, email: string) {
  const password = randomUUID();
  await page.goto("/profile");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole("link", { name: "Create account" }).click();
  await expect(
    page.getByRole("heading", { name: "Create your account" }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Password", { exact: true }),
  ).toHaveAccessibleDescription(/8–128/);
  await page.getByLabel("Name", { exact: true }).fill(user.name);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("status")).toContainText("Account created");
  await signIn(page, email, password);
  await expect(page).toHaveURL(/\/profile$/);
  await page.getByLabel("City").fill("Pune");
  await page.getByLabel("Delivery address").fill("Test address");
  await page.getByLabel("Latitude").fill("18");
  await page.getByLabel("Longitude").fill("73");
  await page.getByRole("button", { name: "Create profile" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();
  await page.getByLabel("Budget").fill("250");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();
  await page.getByRole("link", { name: "Back to Genie" }).click();
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("link", { name: "Your profile" }).click();
  await expect(page.getByLabel("Budget")).toHaveValue("250.00");
  expect(
    await page.evaluate(() => localStorage.length + sessionStorage.length),
  ).toBe(0);
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
}

test("@auth mobile registration, profile and logout", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.clock.install({ time: now });
  await intercept(page);
  await registerAndEdit(page, user.email);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
});
test("@auth desktop preserves a deep link through MCP renewal and requires full login on expiry", async ({
  page,
}) => {
  await page.clock.install({ time: now });
  const targets = await intercept(page);
  await page.goto("/chat/example");
  await signIn(page, user.email, randomUUID());
  await expect(
    page.getByRole("heading", { name: "Conversation unavailable" }),
  ).toBeVisible();
  await page.clock.fastForward(1801000);
  await expect(
    page.getByRole("heading", { name: "Reconnect Genie" }),
  ).toBeVisible();
  const reconnect = page.getByRole("button", { name: "Reconnect Genie" });
  await expect(reconnect).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 390, height: 510 });
  await expect(reconnect).toBeInViewport({ ratio: 1 });
  await page.getByLabel("Password", { exact: true }).fill(randomUUID());
  await reconnect.click();
  await expect(
    page.getByRole("heading", { name: "Reconnect Genie" }),
  ).toBeHidden();
  expect(targets).toEqual(["commerce", "mcp", "mcp"]);
  await expect(page).toHaveURL(/\/chat\/example$/);
  await page.clock.fastForward(86400000);
  await expect(page.getByRole("alert")).toContainText("session expired");
  await expect(page).toHaveURL(/\/login$/);
});
test("@auth reload clears the session", async ({ page }) => {
  await page.clock.install({ time: now });
  await intercept(page);
  await page.goto("/");
  await signIn(page, user.email, randomUUID());
  await expect(
    page.getByRole("heading", { name: "What are you craving today?" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
});

test("@auth unavailable history does not block Genie after sign-in", async ({
  page,
}) => {
  await page.clock.install({ time: now });
  await intercept(page);
  let unavailable = true;
  await page.route("**/api/commerce/genie/sessions?*", (route) => {
    return unavailable
      ? route.fulfill({ status: 404, body: "NOT_FOUND" })
      : route.fulfill({ json: [] });
  });
  await page.goto("/");
  await signIn(page, user.email, randomUUID());
  await expect(page.getByLabel("Message Genie")).toBeVisible();
  const retry = page.getByRole("button", { name: "Retry history" });
  await expect(retry).toBeVisible();
  unavailable = false;
  await retry.click();
  await expect(page.getByText(/No conversations yet/)).toBeVisible();
});
