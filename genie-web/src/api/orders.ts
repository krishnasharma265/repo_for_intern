import { authenticated, useAuth } from "@/stores/auth";
import {
  parseHistoricalOrder,
  publicOrder,
  parseOrder,
  parseOrders,
  type Preview,
} from "@/types/checkout";
import { invalid, uuid } from "@/types/events";
import { parseTracking } from "@/types/orders";

export async function listOrders(limit = 20, offset = 0, signal?: AbortSignal) {
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isSafeInteger(offset) ||
    offset < 0
  )
    return invalid();
  const page = parseOrders(
    await authenticated.commerce(
      "/orders?limit=" + limit + "&offset=" + offset,
      { signal },
    ),
  );
  if (
    page.limit !== limit ||
    page.offset !== offset ||
    page.orders.length > limit ||
    page.orders.length > Math.max(0, page.total - offset) ||
    (!page.orders.length && offset < page.total)
  )
    return invalid();
  return page;
}
export async function getOrderStatus(id: string, signal?: AbortSignal) {
  const data = parseTracking(
    await authenticated.commerce("/orders/" + uuid(id) + "/status", { signal }),
  );
  return data.order_id === id ? data : invalid();
}
export async function getOrder(id: string, signal?: AbortSignal) {
  return publicOrder(await readDetail(id, parseHistoricalOrder, signal));
}
async function readDetail<T extends { id: string; user_id: string }>(
  id: string,
  parse: (value: unknown) => T,
  signal?: AbortSignal,
) {
  const result = parse(
    await authenticated.commerce("/orders/" + uuid(id), { signal }),
  );
  return result.id === id &&
    result.user_id === useAuth.getState().session?.user.id
    ? result
    : invalid();
}
// Summaries omit confirmation_id. Only an exact detail match resolves a lost response.
export async function findOrder(
  p: Preview,
  confirmation: string,
  signal: AbortSignal,
) {
  const page = await listOrders(20, 0, signal);
  for (const row of page.orders.slice(0, 20)) {
    if (
      row.restaurant_id !== p.restaurant_id ||
      row.total_amount !== p.total_amount
    )
      continue;
    const detail = await readDetail(row.id, parseOrder, signal);
    if (detail.confirmation_id === confirmation) return detail;
  }
}
