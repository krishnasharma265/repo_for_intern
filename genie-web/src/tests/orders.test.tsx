import { beforeEach, afterEach, it, expect, vi } from "vitest";
import {
  act,
  render,
  renderHook,
  screen,
  fireEvent,
} from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router";
import {
  mockLogin,
  credentials,
  reset,
  deferredResponse,
  user,
} from "./authFixtures";
import { checkoutData } from "./checkoutFixtures";
import { useAuth } from "@/stores/auth";
import { listOrders, getOrder, getOrderStatus } from "@/api/orders";
import { useOrderStatus } from "@/hooks/useOrderStatus";
import {
  StatusBadge,
  StatusTimeline,
} from "@/components/orders/StatusTimeline";
import { Orders } from "@/pages/Orders";
import { OrderDetail } from "@/pages/OrderDetail";
import { statuses } from "@/types/checkout";
import type { Status } from "@/types/orders";
const f = checkoutData(user.id);
const id = f.order.id;
const mock = vi.fn<typeof fetch>();
const reply = (value: unknown) =>
  mock.mockResolvedValueOnce(Response.json(value));
function tracking(status: Status = "PLACED") {
  return {
    order_id: id,
    status,
    eta_minutes: 35,
    history: [{ status, message: null, created_at: f.order.created_at }],
  };
}
beforeEach(async () => {
  mockLogin();
  await useAuth.getState().login(credentials);
  vi.stubGlobal("fetch", mock.mockReset());
});
afterEach(() => {
  reset();
  vi.restoreAllMocks();
});
it("uses Commerce authorization and exact order routes", async () => {
  reply({ ...f.list, offset: 20, total: 21 });
  reply(f.order);
  reply(tracking());
  await listOrders(20, 20);
  expect((await getOrder(id)).total_amount).toBe("180.00");
  await getOrderStatus(id);
  expect(mock.mock.calls.map(([path]) => path)).toEqual([
    "/api/commerce/orders?limit=20&offset=20",
    "/api/commerce/orders/" + id,
    "/api/commerce/orders/" + id + "/status",
  ]);
  expect(
    mock.mock.calls.every(
      ([, o]) =>
        o?.method === "GET" &&
        new Headers(o.headers).get("Authorization") ===
          "Bearer " + useAuth.getState().session?.commerce.value,
    ),
  ).toBe(true);
});
it.each([0, -1, 101, 1.2])(
  "rejects invalid limits %i before a request",
  async (limit) => {
    await expect(listOrders(limit)).rejects.toMatchObject({
      kind: "invalid-response",
    });
    expect(mock).not.toHaveBeenCalled();
  },
);
it("rejects foreign, inconsistent, unknown or malformed records", async () => {
  for (const fields of [
    { user_id: crypto.randomUUID() },
    { total_amount: 180 },
    { status: "DONE" },
  ]) {
    reply({ ...f.order, ...fields });
    await expect(getOrder(id)).rejects.toMatchObject({
      kind: "invalid-response",
    });
  }
  for (const fields of [
    { status: "OTHER" },
    { order_id: user.id },
    { eta_minutes: -1 },
    { history: [{}] },
    { status: "DELIVERED" },
  ]) {
    reply({ ...tracking(), ...fields });
    await expect(getOrderStatus(id)).rejects.toMatchObject({
      kind: "invalid-response",
    });
  }
  reply({ ...f.list, offset: 10 });
  await expect(listOrders()).rejects.toThrow();
});
it("normalizes failures and aborted requests", async () => {
  mock.mockRejectedValueOnce(Error("private"));
  await expect(listOrders()).rejects.toMatchObject({ kind: "network" });
  const c = new AbortController();
  mock.mockImplementationOnce(async (_, init) => {
    init?.signal?.throwIfAborted();
    return Response.json(f.order);
  });
  c.abort();
  await expect(getOrder(id, c.signal)).rejects.toMatchObject({
    kind: "cancelled",
  });
});
const tick = async (ms = 0) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};
it("polls after completion, avoids overlap and stops on delivery", async () => {
  vi.useFakeTimers();
  const wait = deferredResponse();
  mock.mockReturnValueOnce(wait.promise);
  const { result } = renderHook(() => useOrderStatus(id, "PLACED"));
  await tick(10000);
  act(() => result.current.refresh());
  expect(mock).toHaveBeenCalledOnce();
  wait.resolve(Response.json(tracking()));
  await tick();
  reply(tracking("DELIVERED"));
  await tick(4999);
  expect(mock).toHaveBeenCalledOnce();
  await tick(1);
  expect(result.current.data?.status).toBe("DELIVERED");
  await tick(60000);
  expect(mock).toHaveBeenCalledTimes(2);
});
it("backs off on failure and returns to the default interval", async () => {
  vi.useFakeTimers();
  mock.mockRejectedValueOnce(Error("private"));
  reply(tracking("ACCEPTED"));
  reply(tracking("PREPARING"));
  const { result } = renderHook(() => useOrderStatus(id, "PLACED"));
  await tick();
  expect(result.current.error).not.toContain("private");
  await tick(9999);
  expect(mock).toHaveBeenCalledOnce();
  await tick(1);
  expect(result.current.data?.status).toBe("ACCEPTED");
  await tick(5000);
  expect(result.current.data?.status).toBe("PREPARING");
});
it("pauses and cancels in a hidden tab and rejects its late response", async () => {
  vi.useFakeTimers();
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  const old = deferredResponse();
  mock.mockReturnValueOnce(old.promise);
  const { result } = renderHook(() => useOrderStatus(id, "PLACED"));
  await tick();
  hidden.mockReturnValue(true);
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  expect(mock.mock.calls[0]![1]?.signal?.aborted).toBe(true);
  await tick(60000);
  expect(mock).toHaveBeenCalledOnce();
  reply(tracking("ACCEPTED"));
  hidden.mockReturnValue(false);
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  await tick();
  old.resolve(Response.json(tracking()));
  await tick();
  expect(result.current.data?.status).toBe("ACCEPTED");
});
it.each(["logout", "navigation"])("cancels on %s", async (reason) => {
  vi.useFakeTimers();
  const wait = deferredResponse();
  mock.mockReturnValueOnce(wait.promise);
  const { unmount } = renderHook(() => useOrderStatus(id, "PLACED"));
  await tick();
  if (reason === "logout") act(() => useAuth.getState().logout());
  else unmount();
  expect(mock.mock.calls[0]![1]?.signal?.aborted).toBe(true);
  wait.resolve(Response.json(tracking()));
  await tick(60000);
  expect(mock).toHaveBeenCalledOnce();
});
it.each(statuses)("renders a text badge for %s", (status) => {
  const { container } = render(<StatusBadge status={status} />);
  expect(container.textContent?.length).toBeGreaterThan(3);
});
it("renders cancellation without future delivery or duplicate steps", () => {
  const t = tracking("CANCELLED");
  t.history.push(...t.history);
  render(<StatusTimeline tracking={t} />);
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
  expect(screen.queryByText("Delivered")).toBeNull();
  expect(screen.getByText("Current")).toBeVisible();
});
it("recovers from failed history and displays empty state", async () => {
  mock.mockRejectedValueOnce(Error("private"));
  reply({ ...f.list, total: 0, orders: [] });
  render(
    <MemoryRouter>
      <Orders />
    </MemoryRouter>,
  );
  expect(screen.getByRole("status")).toBeVisible();
  fireEvent.click(await screen.findByText("Try again"));
  expect(await screen.findByText("No orders yet")).toBeVisible();
});
it("appends pages in response order and deduplicates order IDs", async () => {
  const rows = Array.from({ length: 20 }, () => ({
    ...f.list.orders[0],
    id: crypto.randomUUID(),
  }));
  mock.mockImplementation(async (url) =>
    String(url).includes("/restaurants/")
      ? Response.json({}, { status: 404 })
      : Response.json(
          String(url).endsWith("offset=0")
            ? { ...f.list, total: 22, orders: rows }
            : {
                ...f.list,
                total: 22,
                offset: 20,
                orders: [rows[19], f.list.orders[0]],
              },
        ),
  );
  render(
    <MemoryRouter>
      <Orders />
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByText("Load more orders"));
  await screen.findByText("Order " + id);
  expect(screen.getAllByRole("listitem")).toHaveLength(21);
  expect(
    mock.mock.calls.filter(([url]) => String(url).includes("offset=20")),
  ).toHaveLength(1);
});
it("renders snapshots, no confirmation ID and unavailable zero ETA", async () => {
  mock.mockImplementation(async (url) =>
    String(url).includes("restaurants")
      ? Response.json({}, { status: 404 })
      : Response.json(
          String(url).endsWith("status")
            ? { ...tracking(), eta_minutes: 0 }
            : f.order,
        ),
  );
  render(
    <MemoryRouter initialEntries={["/orders/" + id]}>
      <Routes>
        <Route path="/orders/:orderId" element={<OrderDetail />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByText("Estimate unavailable");
  expect(screen.getByText(/12 Garden Lane/)).toBeVisible();
  expect(screen.getByText("Garden Paneer")).toBeVisible();
  expect(screen.getByText("1 × ₹180.00")).toBeVisible();
  expect(
    document.body.textContent?.includes(f.order.confirmation_id) ?? false,
  ).toBe(false);
});

it("projects only public detail fields and handles an absent duration", async () => {
  reply({ ...f.order, eta_minutes: undefined });
  const data = await getOrder(id);
  expect(data.eta_minutes).toBeUndefined();
  expect(data).not.toHaveProperty("confirmation_id");
  expect(data).not.toHaveProperty("user_id");
});
it("stops after cancellation and on missing order status", async () => {
  vi.useFakeTimers();
  reply(tracking("CANCELLED"));
  const view = renderHook(() => useOrderStatus(id, "PLACED"));
  await tick(80000);
  expect(mock).toHaveBeenCalledOnce();
  expect(view.result.current.data?.status).toBe("CANCELLED");
  view.unmount();
  mock.mockResolvedValueOnce(
    Response.json({ detail: "private" }, { status: 404 }),
  );
  const other = renderHook(() => useOrderStatus(id, "PLACED"));
  await tick(80000);
  expect(mock).toHaveBeenCalledTimes(2);
  expect(other.result.current.error).toBe("Order unavailable.");
});
it("keeps Commerce reads valid on MCP expiry and isolates a new account", async () => {
  vi.useFakeTimers();
  reply(tracking());
  const late = deferredResponse();
  mock.mockReturnValueOnce(late.promise);
  const view = renderHook(() => useOrderStatus(id, "PLACED"));
  await tick();
  act(() => useAuth.getState().expire("mcp"));
  await tick(5000);
  expect(mock).toHaveBeenCalledTimes(2);
  act(() => useAuth.getState().logout());
  const other = {
    ...user,
    id: crypto.randomUUID(),
    email: "second@example.com",
  };
  mockLogin(other);
  await useAuth.getState().login({ ...credentials, email: other.email });
  late.resolve(Response.json(tracking("DELIVERED")));
  await tick(60000);
  expect(view.result.current.data?.status).not.toBe("DELIVERED");
  expect(mock.mock.calls[1]![1]?.signal?.aborted).toBe(true);
});
it("does not let an earlier order response populate a different route", async () => {
  const old = deferredResponse();
  const other = checkoutData(user.id);
  mock
    .mockReturnValueOnce(old.promise)
    .mockImplementation(async (url) =>
      String(url).includes("restaurants")
        ? Response.json({}, { status: 404 })
        : Response.json(
            String(url).endsWith("status")
              ? { ...tracking(), order_id: other.order.id }
              : other.order,
          ),
    );
  const route = (key: string) => (
    <MemoryRouter key={key} initialEntries={["/orders/" + key]}>
      <Routes>
        <Route path="/orders/:orderId" element={<OrderDetail />} />
      </Routes>
    </MemoryRouter>
  );
  const view = render(route(id));
  await vi.waitFor(() => expect(mock).toHaveBeenCalledOnce());
  view.rerender(route(other.order.id));
  await screen.findByText("Order " + other.order.id);
  await act(async () => old.resolve(Response.json(f.order)));
  expect(screen.queryByText("Order " + id)).toBeNull();
  expect(mock.mock.calls[0]![1]?.signal?.aborted).toBe(true);
});
it("pauses unknown status until a manual refresh", async () => {
  vi.useFakeTimers();
  reply({ ...tracking(), status: "UNRECOGNIZED" });
  reply(tracking("DELIVERED"));
  const view = renderHook(() => useOrderStatus(id, "PLACED"));
  await tick(80000);
  expect(mock).toHaveBeenCalledOnce();
  act(() => view.result.current.refresh());
  await tick();
  expect(view.result.current.data?.status).toBe("DELIVERED");
});
