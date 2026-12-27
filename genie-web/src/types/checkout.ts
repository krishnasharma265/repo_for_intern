import {
  bool,
  count,
  invalid,
  list,
  positive,
  shape,
  text,
  uuid,
  type GenieEvent,
} from "./events";
import { dishId, quantity, type Cart } from "./cart";

const id = (x: unknown) => dishId(text(x));
const label = (x: unknown) => (text(x).trim() ? text(x) : invalid());
const amount = (x: unknown) =>
  /^\d{1,8}(?:\.\d{1,2})?$/.test(text(x)) ? text(x) : invalid();
const payable = (x: unknown) => (/[1-9]/.test(amount(x)) ? text(x) : invalid());
export const date = (x: unknown) =>
  /^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/.test(text(x)) &&
  Number.isFinite(Date.parse(text(x)))
    ? text(x)
    : invalid();
const units = (x: unknown) => quantity(positive(x));
const line = { id: uuid, dish_id: id, quantity: units, unit_price: amount };
const reference = {
  cart_id: uuid,
  cart_version: positive,
  total_amount: payable,
};
const preview = shape({
  ...reference,
  restaurant_id: id,
  items: list(shape({ ...line, name: label, total_price: amount })),
  subtotal: amount,
  snapshot_hash: (x) => (/^[a-f0-9]{64}$/.test(text(x)) ? text(x) : invalid()),
  delivery_address: label,
  budget_exceeded: bool,
  requires_extra_confirmation: bool,
});
export function parsePreview(x: unknown) {
  const p = preview(x);
  if (
    !p.items.length ||
    new Set(p.items.map((i) => i.dish_id)).size !== p.items.length ||
    new Set(p.items.map((i) => i.id)).size !== p.items.length
  )
    return invalid();
  return p;
}
export type Preview = ReturnType<typeof parsePreview>;
export type Prepared = Extract<
  GenieEvent,
  { type: "checkout.prepared" }
>["data"];
export function matchesCart(p: Preview | Prepared, c?: Cart) {
  return (
    !!c &&
    p.cart_id === c.id &&
    p.cart_version === c.version &&
    p.restaurant_id === c.restaurant_id &&
    p.subtotal === c.subtotal &&
    p.items.length === c.items.length &&
    p.items.length > 0 &&
    c.items.every((i) =>
      p.items.some(
        (j) =>
          j.dish_id === i.dish_id &&
          (!("id" in j) || i.id === j.id) &&
          j.name === i.name &&
          j.quantity === i.quantity &&
          j.unit_price === i.unit_price &&
          j.total_price === i.total_price,
      ),
    )
  );
}
export type ConfirmationRequest = Pick<
  Preview,
  "cart_version" | "snapshot_hash"
> & {
  approval_ref?: string;
  approved_amount: string;
  confirmed: true;
  extra_confirmation: boolean;
};
export const parseConfirmation = shape({
  ...reference,
  confirmation_id: uuid,
  expires_at: date,
  status: (x): "confirmed" => (x === "confirmed" ? x : invalid()),
});
export type Confirmation = ReturnType<typeof parseConfirmation>;
export type OrderRequest = Pick<Confirmation, "confirmation_id">;
export const statuses = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
] as const;
export const orderStatus = (x: unknown) =>
  statuses.find((v) => v === x) ?? invalid();
const summary = {
  id: uuid,
  restaurant_id: id,
  status: orderStatus,
  total_amount: payable,
  created_at: date,
};
export const parseOrders = shape({
  orders: list(
    shape({
      ...summary,
      restaurant_name: (value) => (value == null ? undefined : label(value)),
    }),
  ),
  total: count,
  limit: positive,
  offset: count,
});
const orderFields = {
  ...summary,
  user_id: uuid,
  confirmation_id: uuid,
  delivery_address: label,
  delivery_city: label,
  items: list(shape({ ...line, dish_name: label, subtotal: amount })),
};
const order = shape({ ...orderFields, eta_minutes: count });
const historicalOrder = shape({
  ...orderFields,
  eta_minutes: (v) => (v == null ? undefined : count(v)),
});
function checked<T extends { items: { dish_id: string }[] }>(o: T) {
  if (
    !o.items.length ||
    new Set(o.items.map((i) => i.dish_id)).size !== o.items.length
  )
    return invalid();
  return o;
}
export const parseOrder = (x: unknown) => checked(order(x));
export const parseHistoricalOrder = (x: unknown) => checked(historicalOrder(x));
export type Order = ReturnType<typeof parseOrder>;
export type Receipt = Omit<Order, "confirmation_id" | "user_id">;
export function receipt(
  o: Order,
  user: string,
  confirmation: Confirmation,
  p: Preview,
): Receipt {
  if (
    o.user_id !== user ||
    o.confirmation_id !== confirmation.confirmation_id ||
    o.restaurant_id !== p.restaurant_id ||
    o.total_amount !== p.total_amount ||
    o.delivery_address !== p.delivery_address ||
    o.items.length !== p.items.length ||
    !o.items.every((i) =>
      p.items.some(
        (j) =>
          j.dish_id === i.dish_id &&
          j.name === i.dish_name &&
          j.unit_price === i.unit_price &&
          j.total_price === i.subtotal &&
          j.quantity === i.quantity,
      ),
    )
  )
    return invalid();
  return publicOrder(o);
}
type HistoricalOrder = ReturnType<typeof parseHistoricalOrder>;
export type OrderDetails = Omit<HistoricalOrder, "confirmation_id" | "user_id">;
export function publicOrder(o: Order): Receipt;
export function publicOrder(o: HistoricalOrder): OrderDetails;
export function publicOrder(o: HistoricalOrder): OrderDetails {
  const {
    id,
    restaurant_id,
    status,
    total_amount,
    created_at,
    delivery_address,
    delivery_city,
    eta_minutes,
    items,
  } = o;
  return {
    id,
    restaurant_id,
    status,
    total_amount,
    created_at,
    delivery_address,
    delivery_city,
    eta_minutes,
    items,
  };
}
