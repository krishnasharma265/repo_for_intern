import { blocked, useCart } from "@/stores/cart";
import type { CartItem } from "@/types/cart";
import { rupees } from "@/components/restaurants/catalogFormat";
import { QuantityControl } from "./QuantityControl";
const messages = new Map([
  ["city", "Outside your saved delivery city."],
  ["diet", "Conflicts with your saved diet."],
  ["allergens", "Contains a restricted allergen."],
  ["unknown_allergens", "Allergen information unavailable."],
  ["unavailable", "Restaurant unavailable."],
]);
export function CartWarnings({ item }: { item: CartItem }) {
  if (!item.conflicts?.length) return null;
  return (
    <p className="text-error text-sm">
      {item.name} ·{" "}
      {item.conflicts
        .map((key) => messages.get(key) ?? "Review this item.")
        .join(" ")}
    </p>
  );
}
export function CartLine({ item }: { item: CartItem }) {
  const state = useCart();
  return (
    <li className="border-t border-border py-4">
      <div className="flex justify-between gap-3 font-semibold text-base">
        <span>{item.name}</span>
        <span className="tabular-nums shrink-0">
          {rupees(item.total_price)}
        </span>
      </div>
      <CartWarnings item={item} />
      <p className="text-secondary mt-1 tabular-nums">
        {rupees(item.unit_price)} each
      </p>
      <div className="flex flex-wrap justify-between items-center gap-2 mt-3">
        <QuantityControl item={item} />
        <button
          className="ghost-action danger px-1 text-sm"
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
