import { deferredResponse } from "./authFixtures";
import { act, render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { it, expect, afterEach, vi } from "vitest";
import { App } from "@/App";
import { useAuth } from "@/stores/auth";
import { credentials, mockLogin, user, reset } from "./authFixtures";

afterEach(reset);
function open(path: string, from?: string) {
  render(
    <MemoryRouter initialEntries={[{ pathname: path, state: { from } }]}>
      <App />
    </MemoryRouter>,
  );
}
function fill() {
  fireEvent.change(screen.getByLabelText("Email address"), {
    target: { value: credentials.email },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: credentials.password },
  });
}
it.each([
  ["/", "Welcome back"],
  ["/login", "Welcome back"],
  ["/signup", "Create your account"],
  ["/profile", "Welcome back"],
  ["/orders", "Welcome back"],
  ["/orders/123", "Welcome back"],
  ["/chat/abc", "Welcome back"],
  ["/unknown", "Page not found"],
])("guards %s", (path, title) => {
  open(path);
  expect(screen.getByRole("heading", { name: title })).toBeVisible();
  expect(screen.getByRole("link", { name: "Twiggy" })).toHaveAttribute(
    "href",
    "/",
  );
});
it.each([
  ["/", "What are you craving today?"],
  ["/orders", "Orders"],
  ["/orders/123", "Order details"],
  ["/chat/abc", "Conversation unavailable"],
  ["/login", "What are you craving today?"],
  ["/signup", "What are you craving today?"],
])("allows authenticated navigation to %s", async (path, title) => {
  mockLogin();
  await useAuth.getState().login(credentials);
  open(path);
  expect(screen.getByRole("heading", { name: title })).toBeVisible();
  if (path.startsWith("/orders"))
    expect(screen.queryByText(/planned for a later phase/)).toBeNull();
});
it("restores the intended route, then signs out", async () => {
  mockLogin();
  open("/orders/123");
  fill();
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByText("Order details")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(await screen.findByText("Welcome back")).toBeVisible();
  expect(useAuth.getState().session).toBeNull();
  mockLogin();
  fill();
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(
    await screen.findByRole("heading", { name: "What are you craving today?" }),
  ).toBeVisible();
});
it.each([
  "//outside.example",
  "https://outside.example",
  "/orders/../logout",
  "/chat/%2Fbad",
])("rejects unsafe redirect %s", async (from) => {
  mockLogin();
  open("/login", from);
  fill();
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(
    await screen.findByRole("heading", { name: "What are you craving today?" }),
  ).toBeVisible();
});
it("validates credentials, toggles visibility and prevents duplicate requests", async () => {
  const pending = deferredResponse();
  const mock = vi.fn().mockReturnValue(pending.promise);
  vi.stubGlobal("fetch", mock);
  open("/login");
  const button = screen.getByRole("button", { name: "Sign in" });
  fireEvent.click(button);
  expect(screen.getByText(/valid email/)).toBeVisible();
  expect(mock).not.toHaveBeenCalled();
  fill();
  fireEvent.click(screen.getByLabelText("Show password"));
  expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");
  fireEvent.click(button);
  fireEvent.click(button);
  expect(button).toBeDisabled();
  expect(mock).toHaveBeenCalledOnce();
  expect(screen.getByLabelText("Password")).toHaveValue("");
  pending.resolve(Response.json({}, { status: 401 }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Incorrect email or password",
  );
});
it("validates signup, handles duplicates and navigates to login after success", async () => {
  const mock = vi
    .fn()
    .mockResolvedValueOnce(Response.json({}, { status: 409 }))
    .mockResolvedValueOnce(Response.json(user));
  vi.stubGlobal("fetch", mock);
  open("/signup");
  const submit = () =>
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  submit();
  expect(screen.getByText(/8–128/)).toBeVisible();
  expect(mock).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Name"), {
    target: { value: user.name },
  });
  fill();
  submit();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "already be registered",
  );
  expect(mock.mock.calls[0]?.[0]).toBe("/api/commerce/auth/register");
  expect(JSON.parse(mock.mock.calls[0]?.[1].body)).toEqual({
    name: user.name,
    ...credentials,
  });
  fill();
  submit();
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Account created",
  );
  expect(screen.getByLabelText("Password")).toHaveValue("");
});
it("prompts on MCP expiry before full Commerce expiration", async () => {
  vi.useFakeTimers();
  mockLogin();
  await useAuth.getState().login(credentials);
  open("/chat/abc");
  act(() => vi.advanceTimersByTime(900000));
  expect(
    screen.getByRole("heading", { name: "Reconnect Genie" }),
  ).toBeVisible();
  expect(screen.getByText("Conversation unavailable")).toBeVisible();
  expect(screen.getByLabelText("Email address")).toHaveAttribute("readonly");
  act(() => vi.advanceTimersByTime(86400000));
  expect(screen.getByText("Welcome back")).toBeVisible();
  expect(screen.getByRole("alert")).toHaveTextContent("session expired");
});

it("shows identity, setup and active navigation inside the shell", async () => {
  vi.stubGlobal("innerWidth", 1440);
  mockLogin().mockResolvedValueOnce(Response.json({}, { status: 404 }));
  await useAuth.getState().login(credentials);
  open("/orders/42");
  expect(
    await screen.findByRole("link", { name: "Set delivery location" }),
  ).toHaveAttribute("href", "/profile");
  expect(screen.getAllByText(user.email).length).toBeGreaterThan(0);
  expect(screen.getByRole("link", { name: "My orders" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(
    await screen.findByRole("button", { name: "Retry cart" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("link", { name: "New chat" }));
  expect(screen.getByText("Hi, Test!")).toBeVisible();
});
it("keeps suggestions and edits local, respects IME and preserves the unsent draft", async () => {
  const calls = mockLogin().mockResolvedValueOnce(
    Response.json({}, { status: 404 }),
  );
  await useAuth.getState().login(credentials);
  open("/");
  await screen.findByText("Set delivery location");
  const input = screen.getByLabelText("Message Genie");
  fireEvent.click(screen.getByText("Find pizza near me"));
  expect(input).toHaveValue("Find pizza near me");
  expect(input).toHaveFocus();
  expect(fireEvent.keyDown(input, { key: "Enter", isComposing: true })).toBe(
    true,
  );
  expect(fireEvent.keyDown(input, { key: "Enter", shiftKey: true })).toBe(true);

  expect(screen.getByLabelText("Send message")).toBeEnabled();
  fireEvent.change(input, { target: { value: "a".repeat(4001) } });
  expect(input).toHaveAttribute("aria-invalid", "true");
  fireEvent.click(screen.getByRole("link", { name: "New chat" }));
  expect(screen.getByLabelText("Message Genie")).toHaveValue("a".repeat(4001));
  expect(calls).toHaveBeenCalledTimes(7);
});

it("directs a legacy profile to supported city correction without changing the saved city", async () => {
  const mock = mockLogin();
  await useAuth.getState().login(credentials);
  mock.mockResolvedValueOnce(
    Response.json({
      user_id: user.id,
      updated_at: new Date().toISOString(),
      city: "Ggc",
      address: "Test",
      latitude: 18,
      longitude: 73,
      diet: "veg",
      budget: "500.00",
      allergens: [],
      delivery_city_supported: false,
    }),
  );
  await useAuth.getState().loadProfile();
  open("/");
  fireEvent.click(await screen.findByRole("link", { name: "Update profile" }));
  expect(
    await screen.findByText(/saved delivery city is unsupported/),
  ).toBeVisible();
  expect(screen.getByDisplayValue("Ggc")).toBeVisible();
});
