import { useAuth } from "@/stores/auth";
import { Minus, Plus } from "lucide-react";
import { blocked, useCart } from "@/stores/cart";
import type { CartItem } from "@/types/cart";
export function QuantityControl({ item }: { item: CartItem }) {
  const state = useCart();
  const change = (quantity: number) =>
    void state.mutate({ kind: "update", dish_id: item.dish_id, quantity });
  const unsupported = useAuth(
    (s) => s.profile?.delivery_city_supported === false,
  );
  const busy = !!blocked(state);
  return (
    <div
      role="group"
      aria-label={"Quantity for " + item.name}
      className="inline-flex items-center rounded-control border border-control-edge bg-surface font-semibold tabular-nums"
    >
      <button
        className="icon-action enabled:text-primary-edge enabled:bg-primary-soft"
        disabled={busy || item.quantity <= 1}
        aria-label={"Decrease " + item.name}
        onClick={() => change(item.quantity - 1)}
      >
        <Minus />
      </button>
      <span className="min-w-8 text-center">{item.quantity}</span>
      <button
        className="icon-action enabled:text-primary-edge enabled:bg-primary-soft"
        disabled={unsupported || busy || item.quantity >= 99}
        aria-label={"Increase " + item.name}
        onClick={() => change(item.quantity + 1)}
      >
        <Plus />
      </button>
    </div>
  );
}
