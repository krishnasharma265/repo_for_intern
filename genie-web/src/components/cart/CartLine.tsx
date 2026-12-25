import { blocked, useCart } from "@/stores/cart";
import type { CartItem } from "@/types/cart";
import { rupees } from "@/components/restaurants/catalogFormat";
import { QuantityControl } from "./QuantityControl";
export function CartLine({ item }: { item: CartItem }) {
  const state = useCart();
  return (
    <li className="border-t border-border py-4">
      <div className="flex justify-between gap-3 font-semibold">
        <span>{item.name}</span>
        <span>{rupees(item.total_price)}</span>
      </div>
      <p className="text-secondary mt-1">{rupees(item.unit_price)} each</p>
      <div className="flex flex-wrap justify-between items-center gap-2 mt-3">
        <QuantityControl item={item} />
        <button
          className="font-medium text-primary-edge px-1 disabled:opacity-50"
          disabled={!!blocked(state)}
          aria-label={"Remove " + item.name}
          onClick={() =>
            void state.mutate({ kind: "remove", dish_id: item.dish_id })
          }
        >
          Remove
        </button>
      </div>
    </li>
  );
}
