import { afterEach, beforeEach, it, expect, vi } from "vitest";
import {
  act,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import {
  mockLogin,
  credentials,
  reset,
  deferredResponse,
  user,
} from "./authFixtures";
import { useAuth } from "@/stores/auth";
import { useCart } from "@/stores/cart";
import { useChat } from "@/stores/chat";
import * as api from "@/api/cart";
import { CartPanel } from "@/components/cart/CartPanel";
import { parseCart } from "@/types/cart";
import { decodeEvent } from "@/types/events";

const snapshot = (version = 1, n = 0) => ({
  id: user.id,
  user_id: user.id,
  restaurant_id: n ? "R1" : null,
  version,
  authorized_budget: null,
  items: n
    ? [
        {
          id: user.id,
          dish_id: "D1",
          name: "Dal",
          quantity: n,
          unit_price: "100.10",
          total_price: n === 1 ? "100.10" : "200.20",
        },
      ]
    : [],
  total_items: n,
  subtotal: n ? (n === 1 ? "100.10" : "200.20") : "0.00",
  budget_exceeded: false,
});
const mock = vi.fn<typeof fetch>();
const state = useCart.getState;
const reply = (version = 1, n = 0) =>
  mock.mockResolvedValueOnce(Response.json(snapshot(version, n)));
const event = (data: object) =>
  state().event(
    decodeEvent("cart.updated", {
      timestamp: new Date().toISOString(),
      source: "add_cart_item",
      success: true,
      refresh_required: false,
      ...data,
    })!,
  );
const add = {
  kind: "add",
  dish_id: "D1",
  restaurant_id: "R1",
  quantity: 1,
} as const;
beforeEach(async () => {
  mockLogin();
  await useAuth.getState().login(credentials);
  vi.stubGlobal("fetch", mock.mockReset());
});
afterEach(reset);
it("sends the Commerce bearer and exact methods and bodies", async () => {
  reply();
  reply(2, 1);
  reply(3, 2);
  reply(4);
  reply(5);
  await api.getCart();
  await api.addCartItem("D1");
  await api.updateCartItem("D1", 2);
  await api.removeCartItem("D1");
  await api.clearCart();
  expect(
    mock.mock.calls.map(([url, o]) => [
      String(url).slice(13),
      o?.method,
      o?.body && JSON.parse(String(o.body)),
    ]),
  ).toEqual([
    ["/cart", "GET", undefined],
    ["/cart/items", "POST", { dish_id: "D1", quantity: 1 }],
    ["/cart/items/D1", "PATCH", { quantity: 2 }],
    ["/cart/items/D1", "DELETE", undefined],
    ["/cart", "DELETE", undefined],
  ]);
  expect(
    mock.mock.calls.every(
      ([, o]) =>
        new Headers(o?.headers).get("Authorization") ===
        "Bearer " + useAuth.getState().session?.commerce.value,
    ),
  ).toBe(true);
});
it.each([
  { version: 0 },
  { subtotal: 1.1 },
  { subtotal: "-1" },
  { items: null },
  { restaurant_id: "R" },
  { total_items: 1 },
])("rejects invalid cart %o", (fields) =>
  expect(() => parseCart({ ...snapshot(), ...fields })).toThrow(),
);
it("rejects empty responses, bad quantities and unsafe paths", async () => {
  mock.mockResolvedValueOnce(new Response(null, { status: 204 }));
  await expect(api.clearCart()).rejects.toMatchObject({
    kind: "invalid-response",
  });
  expect(() => api.updateCartItem("D", 0)).toThrow();
  expect(() => api.addCartItem("D", 100)).toThrow();
  expect(() => api.removeCartItem("../cart")).toThrow();
});
it("normalizes cancellation", async () => {
  const controller = new AbortController();
  mock.mockImplementationOnce(async (_, init) => {
    init?.signal?.throwIfAborted();
    return Response.json(snapshot());
  });
  controller.abort();
  await expect(api.getCart(controller.signal)).rejects.toMatchObject({
    kind: "cancelled",
  });
});
it("coalesces initial reads and ignores a late response after an event", async () => {
  const slow = deferredResponse();
  mock.mockReturnValueOnce(slow.promise);
  const read = state().refresh();
  await state().refresh();
  expect(state().sync).toBe("loading");
  event({ cart: snapshot(2, 1) });
  event({ cart: snapshot(2, 1) });
  event({ cart: snapshot(3, 2) });
  slow.resolve(Response.json(snapshot()));
  await read;
  expect(state().cart).toEqual(snapshot(3, 2));
  expect(mock).toHaveBeenCalledOnce();
  expect(state().reviewGeneration).toBeGreaterThan(0);
});
it("rejects stale versions and wrong owners, accepts equal-version repricing from Commerce", async () => {
  reply(3, 2);
  await state().refresh();
  reply(2, 1);
  await state().refresh();
  expect(state().sync).toBe("error");
  expect(state().cart?.version).toBe(3);
  mock.mockResolvedValueOnce(
    Response.json({
      ...snapshot(4),
      user_id: "aaaa1111-2222-4333-8444-555555555555",
    }),
  );
  await state().refresh();
  expect(state().cart?.version).toBe(3);
  const repriced = snapshot(3, 2);
  repriced.subtotal = "220.00";
  repriced.items[0]!.unit_price = "110.00";
  repriced.items[0]!.total_price = "220.00";
  mock.mockResolvedValueOnce(Response.json(repriced));
  await state().refresh();
  expect(state().cart?.subtotal).toBe("220.00");
});
it("refreshes on a missing snapshot and protects against stale events", async () => {
  reply(4, 1);
  event({ refresh_required: true });
  await vi.waitFor(() => expect(state().cart?.version).toBe(4));
  reply(4, 1);
  event({ cart: snapshot(2) });
  await vi.waitFor(() => expect(state().sync).toBe("ready"));
  expect(state().cart?.version).toBe(4);
});
it("serializes direct writes and blocks a competing turn", async () => {
  reply();
  await state().refresh();
  const pending = deferredResponse();
  mock.mockReturnValueOnce(pending.promise);
  const first = state().mutate(add);
  await state().mutate(add);
  useChat.getState().edit("Hello");
  await useChat.getState().send();
  expect(mock).toHaveBeenCalledTimes(2);
  expect(state().cart?.items).toHaveLength(0);
  pending.resolve(Response.json(snapshot(2, 1)));
  await first;
  expect(state().cart?.items).toHaveLength(1);
  state().begin();
  await state().mutate({ kind: "clear" });
  expect(mock).toHaveBeenCalledTimes(2);
});
it("preserves the previous cart on conflict and never issues a delete", async () => {
  reply(2, 1);
  await state().refresh();
  mock.mockResolvedValueOnce(
    Response.json(
      {
        detail: {
          message: "Cart contains items from another restaurant",
          current_restaurant_id: "private",
        },
      },
      { status: 409 },
    ),
  );
  reply(2, 1);
  await state().mutate({ ...add, restaurant_id: "R2" });
  expect(state().message).toMatch(/another restaurant/);
  expect(state().message).not.toContain("private");
  expect(state().cart).toEqual(snapshot(2, 1));
  expect(mock.mock.calls.map(([, o]) => o?.method)).toEqual([
    "GET",
    "POST",
    "GET",
  ]);
});
it("reconciles an unconfirmed clear without replaying it", async () => {
  vi.useFakeTimers();
  reply(2, 1);
  await state().refresh();
  mock.mockRejectedValueOnce(Error("private"));
  reply(2, 1);
  reply(3);
  await state().mutate({ kind: "clear" });
  expect(state().uncertain).toBe(true);
  expect(state().cart?.total_items).toBe(1);
  await vi.advanceTimersByTimeAsync(1600);
  expect(state().cart?.total_items).toBe(0);
  expect(state().uncertain).toBe(false);
  expect(mock.mock.calls.map(([, o]) => o?.method)).toEqual([
    "GET",
    "DELETE",
    "GET",
    "GET",
  ]);
});
it("drops pending writes on logout and account switch", async () => {
  reply();
  await state().refresh();
  const slow = deferredResponse();
  mock.mockReturnValueOnce(slow.promise);
  const write = state().mutate(add);
  useAuth.getState().logout();
  expect(mock.mock.calls[1]![1]?.signal?.aborted).toBe(true);
  const other = { ...user, id: "aaaa1111-2222-4333-8444-555555555555" };
  mockLogin(other);
  await useAuth.getState().login(credentials);
  slow.resolve(Response.json(snapshot(2, 1)));
  await write;
  expect(state().cart).toBeUndefined();
  expect(state().pending).toBeUndefined();
});
it("renders server totals, quantity bounds, confirmation and empty state", async () => {
  reply(2, 1);
  await state().refresh();
  render(<CartPanel />);
  const btn = (name: string) => screen.getByRole("button", { name });
  expect(btn("Decrease Dal")).toBeDisabled();
  expect(screen.getAllByText("₹100.10")).toHaveLength(2);
  act(() => state().begin());
  expect(btn("Remove Dal")).toBeDisabled();
  act(() => state().end(false));
  reply(3, 2);
  fireEvent.click(btn("Increase Dal"));
  await waitFor(() => expect(btn("Decrease Dal")).toBeEnabled());
  fireEvent.click(btn("Clear cart"));
  fireEvent.click(btn("Keep items"));
  expect(mock).toHaveBeenCalledTimes(2);
  reply(4);
  fireEvent.click(btn("Clear cart"));
  fireEvent.click(btn("Yes, clear cart"));
  expect(await screen.findByText("Your cart is empty")).toBeVisible();
});

it("holds one trailing read for bursts of refresh-required notifications", async () => {
  const pending = deferredResponse();
  mock.mockReturnValueOnce(pending.promise);
  reply(4, 2);
  for (let i = 0; i < 10; i++) event({ refresh_required: true });
  expect(mock).toHaveBeenCalledOnce();
  pending.resolve(Response.json(snapshot(3, 1)));
  await vi.waitFor(() => expect(state().cart?.version).toBe(4));
  expect(mock).toHaveBeenCalledTimes(2);
});
it("invalidates a review before a write tool and preserves the cart on MCP expiry", async () => {
  reply(2, 1);
  await state().refresh();
  const before = state().reviewGeneration;
  state().event(
    decodeEvent("tool.started", {
      tool_name: "remove_cart_item",
      tool_call_id: "one",
      timestamp: new Date().toISOString(),
    })!,
  );
  expect(state().reviewGeneration).toBeGreaterThan(before);
  useAuth.getState().expire("mcp");
  expect(state().cart?.total_items).toBe(1);
});
it("renders refresh and retry without replacing a confirmed subtotal", async () => {
  reply(2, 1);
  await state().refresh();
  mock.mockRejectedValueOnce(Error("private"));
  reply(3);
  render(<CartPanel />);
  fireEvent.click(screen.getByRole("button", { name: "Refresh cart" }));
  const retry = await screen.findByText("Retry cart");
  expect(screen.getAllByText("₹100.10")).toHaveLength(2);
  expect(screen.getByRole("button", { name: "Remove Dal" })).toBeDisabled();
  fireEvent.click(retry);
  expect(await screen.findByText("Your cart is empty")).toBeVisible();
});
