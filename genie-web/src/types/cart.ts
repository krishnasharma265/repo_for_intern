import { decodeCart, invalid } from "./events";
export type Cart = ReturnType<typeof decodeCart>;
export type CartItem = Cart["items"][number];
export type Mutation =
  | { kind: "add"; dish_id: string; quantity: number; restaurant_id: string }
  | { kind: "update"; dish_id: string; quantity: number }
  | { kind: "remove"; dish_id: string }
  | { kind: "clear" };
export type Sync = "idle" | "loading" | "refreshing" | "ready" | "error";
export type CartError = { message: string; uncertain: boolean };
export function dishId(id: string) {
  return /^[\w-]+$/.test(id) ? id : invalid();
}
export function quantity(n: number) {
  return Number.isInteger(n) && n >= 1 && n <= 99 ? n : invalid();
}
export function parseCart(input: unknown): Cart {
  const c = decodeCart(input);
  const validMoney = (n: string) => /^\d+(?:\.\d{1,2})?$/.test(n);
  if (
    !validMoney(c.subtotal) ||
    (c.authorized_budget !== null && !validMoney(c.authorized_budget)) ||
    (c.restaurant_id === null) !== (c.items.length === 0) ||
    (c.restaurant_id !== null && !/^[\w-]+$/.test(c.restaurant_id)) ||
    new Set(c.items.map((i) => i.id)).size !== c.items.length ||
    new Set(c.items.map((i) => i.dish_id)).size !== c.items.length ||
    c.items.reduce((sum, i) => sum + quantity(i.quantity), 0) !== c.total_items
  )
    return invalid();
  for (const i of c.items) {
    dishId(i.dish_id);
    if (
      !i.name.trim() ||
      !validMoney(i.unit_price) ||
      !validMoney(i.total_price)
    )
      return invalid();
  }
  return c;
}
