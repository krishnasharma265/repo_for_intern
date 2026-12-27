import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { intercept, now, signIn, user } from "./authFixture";

for (const width of [1440, 900, 390]) {
  test(`@history authenticated lifecycle ${width}`, async ({ page }) => {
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
    const messages = new Map<string, { role: string; content: string }[]>();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    let serial = 0;
    function make(title: string, days: number) {
      const id =
        "bbbb1111-2222-4333-8444-" + String(++serial).padStart(12, "0");
      const time = new Date(now - days * 86400000).toISOString();
      messages.set(id, [
        { role: "user", content: "What would go well with a paneer wrap?" },
        {
          role: "assistant",
          content:
            "Try **cucumber raita** for a cool side, or kachumber salad for a little crunch.",
        },
      ]);
      return { id, title, created_at: time, updated_at: time };
    }
    const first = make("Vegetarian lunch ideas", 0);
    let sessions = [
      first,
      make("Weekend brunch in Pune", 1),
      make("Something spicy for dinner", 1),
      make("Meals under ₹200", 3),
      make("A cozy dinner for two with vegetarian options and dessert", 5),
      make("South Indian breakfast", 9),
    ];
    const path = "/api/commerce/genie/sessions/";
    await page.route(/\/api\/commerce\/genie\/sessions[?/]/, (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const [id, history] = url.pathname.slice(path.length).split("/");
      const respond = (json: unknown) => route.fulfill({ json });
      if (!id)
        return respond(
          sessions.slice(0, Number(url.searchParams.get("limit"))),
        );
      const item = sessions.find((s) => s.id === id);
      if (!item) return route.fulfill({ status: 404, json: {} });
      if (req.method() === "PATCH") item.title = req.postDataJSON().title;
      if (req.method() === "DELETE") {
        sessions = sessions.filter((s) => s.id !== id);
        return respond({ success: true, message: "Conversation deleted" });
      }
      if (history)
        return respond({
          messages: messages.get(id),
          last_message_id: messages.get(id)?.length,
        });
      return respond(item);
    });
    const requests: string[] = [];
    await page.route("**/api/genie/chat/stream", (route) => {
      const { message, session_id } = route.request().postDataJSON();
      const item = session_id
        ? sessions.find((s) => s.id === session_id)!
        : make(message, 0);
      if (!session_id) {
        sessions.unshift(item);
        messages.set(item.id, []);
      }
      requests.push(item.id);
      const answer = "A bowl of dal and rice is a comforting choice.";
      messages
        .get(item.id)!
        .push(
          { role: "user", content: message },
          { role: "assistant", content: answer },
        );
      const frame = (name: string, data: object) =>
        `event: ${name}\ndata: ${JSON.stringify({ timestamp: new Date(now).toISOString(), ...data })}\n\n`;
      return route.fulfill({
        contentType: "text/event-stream",
        body:
          frame("session.ready", { session_id: item.id }) +
          frame("agent.started", { execution_id: "test" }) +
          frame("response.completed", { content: answer }) +
          frame("memory.saved", { session_id: item.id }) +
          frame("agent.completed", {
            execution_id: "test",
            session_id: item.id,
            status: "completed",
            memory_saved: true,
            iterations: 1,
          }),
      });
    });
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const link = (name: string) =>
      page.getByRole("link", { name, exact: true });
    const input = page.getByLabel("Message Genie");
    async function nav() {
      if (width < 1200) await button("Open navigation").click();
    }
    async function shot(name: string) {
      await page.mouse.move(0, 0);
      await page.screenshot({
        path: `artifacts/phase-6.6/${name}.png`,
        animations: "disabled",
        caret: "hide",
      });
    }
    const login = () => signIn(page, user.email, randomUUID());
    await page.goto("/");
    await login();
    const question = "What’s a comforting dinner?";
    await input.fill(question);
    await input.press("Enter");
    await expect(page.getByText(/Response complete/)).toBeVisible();
    await nav();
    await expect(link(question)).toHaveAttribute("aria-current", "page");
    if (width === 1440) await shot("sidebar");
    await link(first.title).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText("cucumber raita")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    if (width === 1440) await shot("history");
    await input.fill("Unsent draft");
    await page.goBack();
    await expect(input).toHaveValue("");
    await page.goForward();
    await expect(input).toHaveValue("Unsent draft");
    await input.fill("One more idea?");
    await input.press("Enter");
    await expect(page.getByText(/Response complete/)).toHaveCount(2);
    expect(requests).toEqual([sessions[0]!.id, first.id]);
    await page.reload();
    await login();
    await expect(page.getByText(/Response complete/)).toHaveCount(2);
    await input.fill("Draft before renewal");
    await page.clock.fastForward(3601000);
    await page.getByLabel("Password", { exact: true }).fill(randomUUID());
    await button("Reconnect Genie").click();
    await expect(button("Send message")).toBeEnabled();
    await expect(input).toHaveValue("Draft before renewal");
    await nav();
    await expect(link(first.title)).toHaveAttribute("aria-current", "page");
    if (width === 390) await shot("mobile");
    await button("Actions for " + first.title).click();
    if (width === 1440) await shot("actions");
    await button("Rename").click();
    const title = page.getByLabel("Conversation title");
    await title.fill("  ");
    await expect(button("Save title")).toBeDisabled();
    await title.fill("Lunch plans");
    await button("Save title").click();
    await expect(link("Lunch plans")).toBeVisible();
    await button("Actions for Lunch plans").click();
    await button("Delete").click();
    await button("Cancel").click();
    await expect(link("Lunch plans")).toBeVisible();
    await button("Actions for Lunch plans").click();
    await button("Delete").click();
    await button("Delete conversation").click();
    await expect(page).toHaveURL("/");
    await expect(input).toHaveValue("");
    await expect(page.getByRole("article")).toHaveCount(0);
    await nav();
    await expect(link("Lunch plans")).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    expect(errors).toEqual([]);
  });
}

test("@history logout isolates accounts in the same tab", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install({ time: now });
  await intercept(page);
  const item = {
    id: "01234567-1234-4321-8888-123456789abc",
    title: "Personal lunch ideas",
    updated_at: new Date(now).toISOString(),
    created_at: new Date(now).toISOString(),
  };
  await page.route(/\/api\/commerce\/genie\/sessions[?/]/, (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({
      json: path.endsWith("/sessions")
        ? [item]
        : path.endsWith("history")
          ? {
              messages: [
                { role: "user", content: "Personal question" },
                { role: "assistant", content: "Personal response" },
              ],
              last_message_id: 2,
            }
          : item,
    });
  });
  await page.goto("/");
  await signIn(page, user.email, randomUUID());
  const input = page.getByLabel("Message Genie");
  await input.fill("Personal draft");
  await page.getByRole("link", { name: item.title }).click();
  await expect(page.getByText("Personal response")).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login");
  const other = {
    name: "Other Customer",
    email: "other@example.com",
    id: randomUUID(),
  };
  await intercept(page, null, other);
  await signIn(page, other.email, randomUUID());
  await expect(page.getByText(/No conversations yet/)).toBeVisible();
  await expect(input).toHaveValue("");
  await expect(page.getByText(/Personal/)).toHaveCount(0);
  await expect(page.getByText(other.email).last()).toBeVisible();
});
