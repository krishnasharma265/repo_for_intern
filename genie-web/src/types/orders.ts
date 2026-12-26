import { date, orderStatus, type parseOrders, type Receipt } from "./checkout";
import { shape, uuid, count, text, list, invalid } from "./events";
export type Status = ReturnType<typeof orderStatus>;
export type OrderPage = ReturnType<typeof parseOrders>;
export type Summary = OrderPage["orders"][number];
export type OrderedItem = Receipt["items"][number];
const tracking = shape({
  order_id: uuid,
  status: orderStatus,
  eta_minutes: (value) => (value == null ? undefined : count(value)),
  history: list(
    shape({
      status: orderStatus,
      message: (x) => (x === null ? null : text(x)),
      created_at: date,
    }),
  ),
});
export function parseTracking(value: unknown) {
  const result = tracking(value);
  // Status and history are separate SQL reads. Reject a mixed snapshot across a transition.
  if (result.history.length && result.history.at(-1)?.status !== result.status)
    return invalid();
  return result;
}
export type Tracking = ReturnType<typeof parseTracking>;
export type Milestone = Tracking["history"][number];
