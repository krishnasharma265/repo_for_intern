import { parseCart } from "@/types/cart";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import {
  mockLogin,
  credentials,
  user,
  reset,
  deferredResponse,
} from "./authFixtures";
import { checkoutData } from "./checkoutFixtures";
import { useCheckout, checkoutFailure } from "@/stores/checkout";
import { ApiError } from "@/api/http";
import { useCart } from "@/stores/cart";
import { useAuth } from "@/stores/auth";
import { useChat } from "@/stores/chat";
import * as api from "@/api/checkout";
import { parsePreview, parseOrder, receipt } from "@/types/checkout";
import { decodeEvent } from "@/types/events";
import { CheckoutDialog } from "@/components/checkout/CheckoutDialog";
const mock = vi.fn<typeof fetch>();
const state = useCheckout.getState;
let f: ReturnType<typeof checkoutData>;
function initialize(high = false) {
  f = checkoutData(user.id, high);
  useAuth.setState({ profile: f.profile, profileState: "ready" });
  useCart.setState({ cart: parseCart(f.cart), sync: "ready" });
}
const reply = (body: unknown, status = 200) =>
  mock.mockResolvedValueOnce(Response.json(body, { status }));
const paths = () => mock.mock.calls.map(([url, o]) => o?.method + " " + url);
async function review() {
  reply(f.preview);
  await state().start();
  expect(state().phase).toBe("review");
}
beforeEach(async () => {
  mockLogin();
  await useAuth.getState().login(credentials);
  vi.stubGlobal("fetch", mock.mockReset());
  initialize();
});
afterEach(() => {
  reset();
  vi.restoreAllMocks();
});
it("uses exact Commerce requests once, validates the receipt and reloads cart", async () => {
  await review();
  await state().submit();
  expect(mock).toHaveBeenCalledOnce();
  state().approve(true);
  reply(f.confirmation);
  reply(f.order);
  reply(f.empty);
  await Promise.all([state().submit(), state().submit()]);
  expect(paths()).toEqual([
    "GET /api/commerce/cart/checkout",
    "POST /api/commerce/cart/confirm",
    "POST /api/commerce/orders",
    "GET /api/commerce/cart",
  ]);
  expect(
    mock.mock.calls.every(
      ([, o]) =>
        new Headers(o?.headers).get("Authorization") ===
        "Bearer " + useAuth.getState().session?.commerce.value,
    ),
  ).toBe(true);
  expect(JSON.parse(String(mock.mock.calls[1]![1]?.body))).toEqual({
    cart_version: 2,
    snapshot_hash: f.preview.snapshot_hash,
    approved_amount: "180.00",
    confirmed: true,
    extra_confirmation: false,
  });
  const body = JSON.parse(String(mock.mock.calls[2]![1]?.body));
  expect(Object.keys(body)).toEqual(["confirmation_id"]);
  expect(body.confirmation_id === f.confirmation.confirmation_id).toBe(true);
  expect(state().phase).toBe("success");
  expect(JSON.stringify(state()).includes(f.confirmation.confirmation_id)).toBe(
    false,
  );
  await vi.waitFor(() =>
    expect(useCart.getState().cart?.items).toHaveLength(0),
  );
  expect(state().order?.id).toBe(f.order.id);
});
it.each([
  { total_amount: 180 },
  { total_amount: "0" },
  { subtotal: "1e3" },
  { items: [] },
  { delivery_address: " " },
  { requires_extra_confirmation: 1 },
  { snapshot_hash: "bad" },
])("rejects malformed previews %o", (fields) => {
  expect(() => parsePreview({ ...f.preview, ...fields })).toThrow();
});
it("rejects mismatched owners, confirmation references, lines and malformed orders", () => {
  for (const fields of [
    { user_id: crypto.randomUUID() },
    { confirmation_id: crypto.randomUUID() },
    { items: [] },
    { status: "PAID" },
    { total_amount: "0.01" },
    { delivery_address: "Other" },
  ]) {
    expect(() =>
      receipt(
        parseOrder({ ...f.order, ...fields }),
        user.id,
        f.confirmation,
        f.preview,
      ),
    ).toThrow();
  }
});
it("rejects cancelled requests and wrong order details", async () => {
  const c = new AbortController();
  mock.mockImplementationOnce(async (_, init) => {
    init?.signal?.throwIfAborted();
    return Response.json(f.preview);
  });
  c.abort();
  await expect(api.getCheckoutPreview(c.signal)).rejects.toMatchObject({
    kind: "cancelled",
  });
  reply(f.order);
  await expect(api.getOrder(crypto.randomUUID())).rejects.toMatchObject({
    kind: "invalid-response",
  });
});
it("does not submit a high value order without both approvals", async () => {
  initialize(true);
  await review();
  state().approve(true);
  await state().submit();
  expect(mock).toHaveBeenCalledOnce();
  state().approve(true, true);
  reply(f.confirmation);
  reply(f.order);
  reply(f.empty);
  await state().submit();
  expect(
    JSON.parse(String(mock.mock.calls[1]![1]?.body)).extra_confirmation,
  ).toBe(true);
});
it("expires a returned approval and clears consent before a fresh review", async () => {
  await review();
  state().approve(true);
  reply({
    ...f.confirmation,
    expires_at: new Date(Date.now() - 1).toISOString(),
  });
  await state().submit();
  expect(state().phase).toBe("expired");
  expect(mock).toHaveBeenCalledTimes(2);
  await review();
  expect(state().consent).toBe(false);
});
it.each([
  { status: "pending" },
  { expires_at: "unknown" },
  { cart_id: crypto.randomUUID() },
  { cart_version: 4 },
  { total_amount: "18.00" },
])("blocks unusable approvals %o", async (fields) => {
  await review();
  state().approve(true);
  reply({ ...f.confirmation, ...fields });
  reply(f.cart);
  await state().submit();
  expect(state().phase).toBe("failed");
  expect(paths()).not.toContain("POST /api/commerce/orders");
});
it("never places after a lost confirmation", async () => {
  await review();
  state().approve(true);
  mock.mockRejectedValueOnce(Error("private"));
  reply(f.cart);
  await state().submit();
  expect(state().error).not.toContain("private");
  expect(paths().filter((p) => p.startsWith("POST"))).toHaveLength(1);
});
it("blocks edits and Genie during confirmation, then discards an invalidated approval", async () => {
  await review();
  state().approve(true);
  const wait = deferredResponse();
  mock.mockReturnValueOnce(wait.promise);
  const task = state().submit();
  state().close();
  expect(state().phase).toBe("confirming");
  useChat.getState().edit("change");
  await useChat.getState().send();
  await useCart.getState().mutate({ kind: "clear" });
  useCart.setState({ reviewGeneration: 1 });
  wait.resolve(Response.json(f.confirmation));
  await task;
  expect(state().phase).toBe("invalidated");
  expect(state().consent).toBe(false);
  expect(mock).toHaveBeenCalledTimes(2);
});
it("ignores late duplicate previews and profile changes cancel review", async () => {
  const wait = deferredResponse();
  mock.mockReturnValueOnce(wait.promise);
  const task = state().start();
  await state().start();
  expect(mock).toHaveBeenCalledOnce();
  useAuth.setState({ profile: { ...f.profile, address: "Updated" } });
  wait.resolve(Response.json(f.preview));
  await task;
  expect(state().phase).toBe("invalidated");
  expect(state().preview).toBeUndefined();
});
it("clears the account and ignores late placement", async () => {
  await review();
  state().approve(true);
  reply(f.confirmation);
  const wait = deferredResponse();
  mock.mockReturnValueOnce(wait.promise);
  const task = state().submit();
  await vi.waitFor(() => expect(state().phase).toBe("placing"));
  useAuth.getState().logout();
  const other = {
    ...user,
    id: crypto.randomUUID(),
    email: "other@example.com",
  };
  mockLogin(other);
  await useAuth.getState().login({ ...credentials, email: other.email });
  wait.resolve(Response.json(f.order));
  await task;
  expect(state().phase).toBe("idle");
  expect(state().order).toBeUndefined();
});
it("holds unknown placement until a confirmation-matched detail exists", async () => {
  await review();
  state().approve(true);
  reply(f.confirmation);
  mock.mockRejectedValueOnce(Error("lost"));
  reply(f.empty);
  reply(f.list);
  reply({ ...f.order, confirmation_id: crypto.randomUUID() });
  await state().submit();
  expect(state().phase).toBe("unknown");
  state().close();
  await state().start();
  await state().submit();
  expect(state().phase).toBe("unknown");
  reply(f.list);
  reply(f.order);
  reply(f.empty);
  await state().check();
  expect(state().order?.id).toBe(f.order.id);
  expect(paths().filter((p) => p.startsWith("POST"))).toHaveLength(2);
});
it("treats prepared events as review hints and never as consent", async () => {
  const emit = (name: string, data: object) =>
    state().event(
      decodeEvent(name, { ...data, timestamp: new Date().toISOString() })!,
    );
  const complete = () =>
    emit("agent.completed", {
      execution_id: "e",
      session_id: user.id,
      iterations: 1,
      status: "completed",
      memory_saved: true,
    });
  emit("checkout.prepared", {
    ...f.preview,
    cart_version: 4,
    requires_confirmation: true,
  });
  complete();
  expect(mock).not.toHaveBeenCalled();
  reply(f.preview);
  emit("checkout.prepared", { ...f.preview, requires_confirmation: true });
  complete();
  await vi.waitFor(() => expect(state().phase).toBe("review"));
  expect(state().consent).toBe(false);
  emit("checkout.invalidated", {
    source: "clear_cart",
    reason: "cart_mutation_attempted",
    message: "internal",
  });
  expect(state().phase).toBe("invalidated");
  expect(mock).toHaveBeenCalledOnce();
});
it("renders accessible review, independent consent and expiry recovery", async () => {
  for (const method of ["showModal", "close"])
    Object.defineProperty(HTMLDialogElement.prototype, method, {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.open = method === "showModal";
      },
    });
  initialize(true);
  await review();
  const { unmount } = render(
    <MemoryRouter>
      <CheckoutDialog leave={vi.fn()} profile={vi.fn()} />
    </MemoryRouter>,
  );
  expect(screen.getByText(/12 Garden Lane/)).toBeVisible();
  expect(screen.getByText("Garden Paneer")).toBeVisible();
  const button = screen.getByRole("button", { name: "Confirm & Place Order" });
  expect(button).toBeDisabled();
  const [first, extra] = screen.getAllByRole("checkbox");
  fireEvent.click(first!);
  expect(button).toBeDisabled();
  fireEvent.click(extra!);
  expect(button).toBeEnabled();
  reply({ ...f.confirmation, expires_at: new Date(0).toISOString() });
  await act(async () => fireEvent.click(button));
  expect(screen.getByText("Refresh checkout")).toBeVisible();
  unmount();
});

it("permits only a user-reviewed recovery with the original approval and unchanged snapshot", async () => {
  await review();
  state().approve(true);
  reply(f.confirmation);
  mock.mockRejectedValueOnce(Error("lost"));
  reply({ ...f.cart, authorized_budget: f.cart.subtotal });
  reply({ ...f.list, total: 0, orders: [] });
  await state().submit();
  expect(state().phase).toBe("unknown");
  reply(f.preview);
  await state().reviewOriginal();
  expect(state().phase).toBe("review");
  expect(state().consent).toBe(false);
  await state().submit();
  expect(paths().filter((p) => p === "POST /api/commerce/orders")).toHaveLength(
    1,
  );
  state().approve(true);
  reply(f.order);
  reply(f.empty);
  await state().submit();
  expect(state().phase).toBe("success");
  expect(
    paths().filter((p) => p === "POST /api/commerce/cart/confirm"),
  ).toHaveLength(1);
  const posts = mock.mock.calls.filter(
    ([url, o]) => url === "/api/commerce/orders" && o?.method === "POST",
  );
  expect(posts).toHaveLength(2);
  expect(posts[0]![1]?.body === posts[1]![1]?.body).toBe(true);
});
it("never repeats placement after a changed recovery snapshot", async () => {
  await review();
  state().approve(true);
  reply(f.confirmation);
  mock.mockRejectedValueOnce(Error("lost"));
  reply({ ...f.cart, authorized_budget: f.cart.subtotal });
  reply({ ...f.list, total: 0, orders: [] });
  await state().submit();
  reply({ ...f.preview, snapshot_hash: "c".repeat(64) });
  await state().reviewOriginal();
  expect(state().phase).toBe("unknown");
  state().approve(true);
  await state().submit();
  expect(paths().filter((p) => p === "POST /api/commerce/orders")).toHaveLength(
    1,
  );
});

it("maps only known checkout details to safe actions", () => {
  expect(
    checkoutFailure(
      new ApiError("http", 409, {
        message: "Dish contains recorded allergens",
        allergens: ["private"],
      }),
    ),
  ).toEqual({
    error: "An item contains a restricted allergen. Remove it before checkout.",
    remedy: "cart",
  });
  expect(
    checkoutFailure(new ApiError("http", 422, "Unsupported delivery city"))
      .remedy,
  ).toBe("profile");
  expect(
    checkoutFailure(new ApiError("http", 409, "Cart is empty")).remedy,
  ).toBe("browse");
  expect(
    checkoutFailure(new ApiError("http", 500, "private")).error,
  ).not.toContain("private");
  expect(checkoutFailure(new ApiError("network")).error).toMatch(/connect/);
});

it("repeats only a timed-out preview read and leaves consent unchecked", async () => {
  const timeout = AbortSignal.abort(
    new DOMException("deadline", "TimeoutError"),
  );
  vi.spyOn(AbortSignal, "timeout").mockReturnValueOnce(timeout);
  mock.mockImplementationOnce(async (_, init) => {
    init?.signal?.throwIfAborted();
    throw Error("expected a deadline");
  });
  reply(f.preview);
  await state().start();
  expect(paths()).toEqual(Array(2).fill("GET /api/commerce/cart/checkout"));
  expect(state().phase).toBe("review");
  expect(state().consent).toBe(false);
});

it("retains a safe timeout reason after a second deadline", async () => {
  const timeout = AbortSignal.abort(
    new DOMException("deadline", "TimeoutError"),
  );
  vi.spyOn(AbortSignal, "timeout")
    .mockReturnValueOnce(timeout)
    .mockReturnValueOnce(timeout);
  const expire: typeof fetch = async (_, init) => {
    init?.signal?.throwIfAborted();
    throw Error("expected a deadline");
  };
  mock.mockImplementationOnce(expire).mockImplementationOnce(expire);
  reply(f.cart);
  await state().start();
  expect(state().error).toMatch(/timed out/);
  expect(paths()).toEqual([
    "GET /api/commerce/cart/checkout",
    "GET /api/commerce/cart/checkout",
    "GET /api/commerce/cart",
  ]);
});

it("does not replay a timed-out confirmation", async () => {
  await review();
  state().approve(true);
  vi.spyOn(AbortSignal, "timeout").mockReturnValueOnce(
    AbortSignal.abort(new DOMException("deadline", "TimeoutError")),
  );
  mock.mockImplementationOnce(async (_, init) => {
    init?.signal?.throwIfAborted();
    throw Error("expected a deadline");
  });
  reply(f.cart);
  await state().submit();
  expect(paths().filter((p) => p.startsWith("POST"))).toEqual([
    "POST /api/commerce/cart/confirm",
  ]);
  expect(state().consent).toBe(false);
});

it("treats a Genie summary without item IDs only as a hint and verifies the Commerce lines", async () => {
  const item = f.preview.items[0]!;
  const prepared = decodeEvent("checkout.prepared", {
    ...f.preview,
    timestamp: new Date().toISOString(),
    requires_confirmation: true,
    items: [
      {
        dish_id: item.dish_id,
        name: item.name,
        unit_price: item.unit_price,
        total_price: item.total_price,
        quantity: item.quantity,
      },
    ],
  })!;
  if (prepared.type !== "checkout.prepared") throw Error("invalid event");
  reply({ ...f.preview, items: [{ ...item, conflicts: [] }] });
  await state().start(prepared.data);
  expect(state().phase).toBe("review");
  expect(state().preview?.items[0]?.id).toBe(item.id);
  expect(state().consent).toBe(false);
  expect(paths()).toEqual(["GET /api/commerce/cart/checkout"]);
});
