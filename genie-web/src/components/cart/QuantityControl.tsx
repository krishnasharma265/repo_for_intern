import { Minus, Plus } from "lucide-react";
import { blocked, useCart } from "@/stores/cart";
import type { CartItem } from "@/types/cart";
export function QuantityControl({ item }: { item: CartItem }) {
  const state = useCart();
  const change = (quantity: number) =>
    void state.mutate({ kind: "update", dish_id: item.dish_id, quantity });
  const busy = !!blocked(state);
  return (
    <div className="flex items-center rounded-control border border-orange-300 bg-orange-50 font-semibold text-primary-edge">
      <button
        className="icon-action disabled:opacity-40"
        disabled={busy || item.quantity <= 1}
        aria-label={"Decrease " + item.name}
        onClick={() => change(item.quantity - 1)}
      >
        <Minus />
      </button>
      <span className="min-w-6 text-center">{item.quantity}</span>
      <button
        className="icon-action disabled:opacity-40"
        disabled={busy || item.quantity >= 99}
        aria-label={"Increase " + item.name}
        onClick={() => change(item.quantity + 1)}
      >
        <Plus />
      </button>
    </div>
  );
}
