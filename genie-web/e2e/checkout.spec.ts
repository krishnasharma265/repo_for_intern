import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { intercept, now, user, signIn } from "./authFixture";
import { controlledStream, start, finish, frame } from "./streamFixture";
import { checkoutData } from "../src/tests/checkoutFixtures";

for (const mode of [
  "manual",
  "genie",
  "high",
  "expired",
  "invalidated",
  "lost",
  "mobile",
  "tablet",
  "small",
  "missing",
]) {
  test("@checkout " + mode, async ({ page }) => {
    const width =
      mode === "high"
        ? 1280
        : mode === "mobile"
          ? 390
          : mode === "small"
            ? 320
            : mode === "tablet"
              ? 900
              : 1440;
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (
        m.type() === "error" &&
        !(mode === "missing" && /404|409/.test(m.text()))
      )
        errors.push(m.text());
    });
    await page.setViewportSize({
      width,
      height:
        mode === "high" || width === 320 ? 568 : width === 390 ? 844 : 900,
    });
    await page.clock.install({ time: now });
    const f = checkoutData(user.id, mode === "high");
    await intercept(page, mode === "missing" ? null : f.profile);
    await page.route("**/api/commerce/restaurants/locations/cities", (route) =>
      route.fulfill({ json: [f.profile.city] }),
    );
    await page.route("**/api/commerce/restaurants/R1", (route) =>
      route.fulfill({
        json: {
          id: f.cart.restaurant_id,
          name: "Garden Kitchen",
          city: f.profile.city,
          rating: "4.5",
          cuisine: "Indian",
          description: "Test restaurant",
          open_hours: "Always",
          is_open: true,
          price_band: 1,
          lat: 18,
          lng: 73,
        },
      }),
    );
    await controlledStream(page);
    let missing = mode === "missing";
    let confirms = 0,
      orders = 0,
      changed = false,
      visible = false;
    await page.route("**/api/commerce/cart**", (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith("/checkout"))
        return missing
          ? route.fulfill({
              status: 409,
              json: { detail: "Complete your delivery profile first" },
            })
          : route.fulfill({ json: f.preview });
      if (path.endsWith("/confirm")) {
        confirms++;
        const data = route.request().postDataJSON();
        expect(data.extra_confirmation).toBe(mode === "high");
        expect(data.approved_amount).toBe(f.preview.total_amount);
        return route.fulfill({
          json: {
            ...f.confirmation,
            expires_at: new Date(
              now + (mode === "expired" ? -60000 : 300000),
            ).toISOString(),
          },
        });
      }
      return route.fulfill({ json: changed ? f.empty : f.cart });
    });
    await page.route("**/api/commerce/orders**", (route) => {
      if (route.request().method() === "POST") {
        orders++;
        changed = true;
        if (mode === "lost") return route.fulfill({ status: 204 });
        return route.fulfill({ json: f.order });
      }
      if (route.request().url().includes("?"))
        return route.fulfill({
          json: visible ? f.list : { ...f.list, total: 0, orders: [] },
        });
      return route.fulfill({ json: f.order });
    });
    const btn = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const dialog = page.getByRole("dialog", {
      name: /checkout|confirmation expired|order placed|order status unknown/i,
    });
    const submit = btn("Confirm & Place Order");
    const shot = async (name: string) => {
      expect(
        await dialog.evaluate((el) =>
          [el, ...el.querySelectorAll("section,footer")].every(
            (e) => e.scrollWidth <= e.clientWidth,
          ),
        ),
      ).toBe(true);
      if (
        [
          "manual",
          "genie",
          "high",
          "expired",
          "invalidated",
          "success",
          "mobile",
        ].includes(name)
      )
        await page.screenshot({
          path: "artifacts/phase-6.10/" + name + ".png",
          caret: "hide",
          animations: "disabled",
        });
    };
    await page.goto("/");
    await signIn(page, user.email, randomUUID());
    if (width < 1200) await btn("Open cart").click();
    const proceed = btn("Proceed to Checkout");
    await expect(proceed).toBeEnabled();
    if (mode === "genie") {
      const input = page.getByLabel("Message Genie");
      await input.fill("Prepare checkout");
      await input.press("Enter");
      await btn("Stop generation").waitFor();
      const tool = { tool_name: "preview_checkout", tool_call_id: "preview" };
      await page.evaluate(
        (v) => window.pushFrame(v),
        start +
          frame("tool.started", tool) +
          frame("tool.completed", { ...tool, success: true, duration_ms: 45 }) +
          frame("checkout.prepared", {
            ...f.preview,
            requires_confirmation: true,
          }) +
          finish("Review your cart."),
      );
    } else await proceed.click();
    if (mode === "missing") {
      await btn("Complete profile").click();
      await expect(page).toHaveURL("/profile");
      missing = false;
      await page.getByLabel("City").fill(f.profile.city);
      await page.getByLabel("Delivery address").fill(f.profile.address);
      await page.getByLabel("Latitude").fill("18");
      await page.getByLabel("Longitude").fill("73");
      await btn("Create profile").click();
      await expect(submit).toBeDisabled();
      await expect(dialog).toContainText(f.profile.address);
      expect(orders + confirms).toBe(0);
      expect(errors).toEqual([]);
      return;
    }
    await expect(submit).toBeDisabled();
    await expect(dialog).toContainText(f.profile.address);
    expect((await dialog.innerText()).includes(f.preview.snapshot_hash)).toBe(
      false,
    );
    await shot(mode === "expired" || mode === "invalidated" ? "before" : mode);
    if (mode === "manual") {
      await page.keyboard.press("Escape");
      await expect(proceed).toBeFocused();
      await proceed.click();
    }
    const checks = dialog.getByRole("checkbox");
    if (width < 1200) await expect(page.locator(".drawer[open]")).toBeHidden();
    if (mode === "high") {
      await expect(checks.last()).not.toBeChecked();
      await expect(checks.last()).toBeInViewport({ ratio: 1 });
      await expect(submit).toBeInViewport({ ratio: 1 });
    }
    await expect(checks.first()).not.toBeChecked();
    await checks.first().check();
    if (mode === "high") {
      await expect(submit).toBeDisabled();
      await checks.last().check();
    }
    expect(orders + confirms).toBe(0);
    if (mode === "invalidated") {
      changed = true;
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await btn("Return to cart").waitFor();
      await shot(mode);
      expect(orders + confirms).toBe(0);
    } else {
      await expect(submit).toBeEnabled();
      await submit.evaluate((el: HTMLButtonElement) => {
        el.click();
        el.click();
      });
      if (mode === "expired") {
        await btn("Refresh checkout").waitFor();
        await shot(mode);
        await btn("Refresh checkout").click();
        await expect(checks.first()).not.toBeChecked();
        expect(orders).toBe(0);
      } else {
        if (mode === "lost") {
          await btn("Check order status").waitFor();
          await btn("Close checkout").click();
          await btn("Check unresolved order").click();
          await btn("View Orders").click();
          await expect(page).toHaveURL("/orders");
          await expect(page.getByText("No orders yet")).toBeVisible();
          expect(orders).toBe(1);
          await btn("Review unresolved checkout").click();
          visible = true;
          await btn("Check order status").click();
        }
        await btn("Return to Genie").waitFor();
        expect(
          (await dialog.innerText()).includes(f.confirmation.confirmation_id),
        ).toBe(false);
        await expect(dialog).toContainText(f.order.id);
        if (mode === "manual") await shot("success");
        await btn("Return to Genie").click();
        await expect(page.getByLabel("Message Genie")).toBeVisible();
        expect(orders).toBe(1);
        if (mode === "manual") {
          await btn("Sign out").click();
          await expect(page).toHaveURL("/login");
          const other = {
            ...user,
            id: randomUUID(),
            email: "other@example.com",
          };
          await intercept(page, { ...f.profile, user_id: other.id }, other);
          await signIn(page, other.email, randomUUID());
          await expect(page.getByText("Your cart is empty")).toBeVisible();
          await expect(dialog).toHaveCount(0);
        }
      }
      expect(confirms).toBe(1);
    }
    expect(errors).toEqual([]);
  });
}

for (const mode of [
  "approve",
  "pending",
  "tampered",
  "different owner",
  "stale",
]) {
  test("@checkout external " + mode, async ({ page }) => {
    await page.clock.install({ time: now });
    const f = checkoutData(user.id, true);
    await intercept(page, f.profile);
    const approvalRef = randomUUID();
    let approvals = 0,
      orders = 0;
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().endsWith("/orders"))
        orders++;
    });
    await page.route("**/api/commerce/cart**", (route) => {
      const request = route.request();
      if (request.url().endsWith("/checkout"))
        return route.fulfill({ json: f.preview });
      if (request.url().endsWith("/confirm")) {
        approvals++;
        expect(request.postDataJSON()).toEqual({
          ...(mode === "pending" ? { approval_ref: approvalRef } : {}),
          cart_version: f.preview.cart_version,
          snapshot_hash: f.preview.snapshot_hash,
          approved_amount: f.preview.total_amount,
          confirmed: true,
          extra_confirmation: true,
        });
        return route.fulfill({
          json: {
            ...f.confirmation,
            expires_at: new Date(now + 300000).toISOString(),
          },
        });
      }
      return route.fulfill({
        json: {
          ...f.cart,
          restaurant_name: "Garden Kitchen",
          restaurant_city: "Pune",
          user_id: mode === "different owner" ? randomUUID() : user.id,
          version: mode === "stale" ? f.cart.version + 1 : f.cart.version,
        },
      });
    });
    const hash = mode === "tampered" ? "a".repeat(64) : f.preview.snapshot_hash;
    await page.goto(
      "/approve/" + hash + (mode === "pending" ? "/" + approvalRef : ""),
    );
    await signIn(page, user.email, "example-password");
    const confirm = page.getByRole("button", { name: "Confirm Order" });
    if (mode === "approve" || mode === "pending") {
      await expect(page.getByText("Garden Kitchen")).toBeVisible();
      await expect(page.getByText(/Above your profile budget/)).toBeVisible();
      const boxes = page.getByRole("checkbox");
      await expect(confirm).toBeDisabled();
      await boxes.first().check();
      await expect(confirm).toBeDisabled();
      await boxes.last().check();
      expect(approvals).toBe(0);
      await confirm.click();
      await expect(
        page.getByText(f.confirmation.confirmation_id),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Copy confirmation ID" }),
      ).toBeVisible();
      await page.clock.fastForward(301000);
      await expect(page.getByText(f.confirmation.confirmation_id)).toHaveCount(
        0,
      );
      await expect(page.getByRole("alert")).toContainText("expired");
      expect(approvals).toBe(1);
    } else {
      await expect(page.getByRole("alert")).toBeVisible();
      await expect(confirm).toHaveCount(0);
      expect(approvals).toBe(0);
    }
    expect(orders).toBe(0);
  });
}
