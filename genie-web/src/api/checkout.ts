import { authenticated } from "@/stores/auth";
import {
  parsePreview,
  parseConfirmation,
  parseOrder,
  type ConfirmationRequest,
  type OrderRequest,
  type Preview,
} from "@/types/checkout";
import { invalid, uuid } from "@/types/events";
export async function getCheckoutPreview(signal?: AbortSignal) {
  return parsePreview(
    await authenticated.commerce("/cart/checkout", { signal }),
  );
}
export async function confirmCheckout(
  p: Preview,
  extra: boolean,
  signal?: AbortSignal,
) {
  if (p.requires_extra_confirmation && !extra) return invalid();
  const body: ConfirmationRequest = {
    cart_version: p.cart_version,
    snapshot_hash: p.snapshot_hash,
    approved_amount: p.total_amount,
    confirmed: true,
    extra_confirmation: extra,
  };
  const result = parseConfirmation(
    await authenticated.commerce("/cart/confirm", {
      method: "POST",
      body,
      signal,
    }),
  );
  if (
    result.cart_id !== p.cart_id ||
    result.cart_version !== p.cart_version ||
    result.total_amount !== p.total_amount
  )
    return invalid();
  return result;
}
export async function placeOrder(confirmation: string, signal?: AbortSignal) {
  const body: OrderRequest = { confirmation_id: uuid(confirmation) };
  return parseOrder(
    await authenticated.commerce("/orders", { method: "POST", body, signal }),
  );
}
export { getOrder, findOrder } from "./orders";
