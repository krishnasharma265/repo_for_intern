import { diets, rupees } from "./catalogFormat";
import { Store, Soup, Star, ArrowRight } from "lucide-react";
import type { Restaurant, Dish, AddIntent } from "@/types/catalog";

function Rating({ rating }: { rating: string }) {
  return (
    <span className="food-rating">
      <Star size={15} fill="currentColor" />
      <span className="sr-only">Rating </span>
      {rating}
    </span>
  );
}
type RestaurantProps = {
  restaurant: Restaurant;
  onMenu?: (id: string) => void;
};
export function RestaurantCard({ restaurant: r, onMenu }: RestaurantProps) {
  return (
    <article className="food-card">
      <div className="food-top">
        <span className="food-icon">
          <Store />
        </span>
        <span className={r.is_open ? "text-green-800" : "text-red-800"}>
          {r.is_open ? "Open" : "Closed"}
        </span>
        <Rating rating={r.rating} />
      </div>
      <h3>{r.name}</h3>
      <p>
        {r.cuisine} · {r.city}
      </p>
      <p>
        Price band {r.price_band}
        {r.distance_km != null && " · " + r.distance_km + " km"}
      </p>
      {onMenu ? (
        <button
          className="food-link"
          aria-label={"View menu at " + r.name}
          onClick={() => onMenu(r.id)}
        >
          View menu <ArrowRight size={17} />
        </button>
      ) : (
        <>
          <p>{r.description}</p>
          <p>Hours · {r.open_hours}</p>
        </>
      )}
    </article>
  );
}
export function RestaurantGrid({
  items,
  onMenu,
}: {
  items: Restaurant[];
  onMenu: (id: string) => void;
}) {
  return (
    <div className="food-grid">
      {items.map((r) => (
        <RestaurantCard key={r.id} restaurant={r} onMenu={onMenu} />
      ))}
    </div>
  );
}
type DishActions = {
  restaurant?: Restaurant;
  onInspect?: (dish: Dish) => void;
  disabled?: boolean;
  adding?: string;
  onAdd?: (intent: AddIntent) => void;
};
export function DishCard({
  dish: d,
  restaurant,
  onInspect,
  disabled,
  adding,
  onAdd,
}: DishActions & { dish: Dish }) {
  const owner = restaurant?.id === d.restaurant_id ? restaurant : undefined;
  return (
    <article className="food-card">
      <div className="food-top">
        <span className="food-icon">
          <Soup />
        </span>
        <span
          className={
            d.veg_type === "veg" ? "text-green-800" : "text-primary-edge"
          }
        >
          {diets[d.veg_type]}
        </span>
        <Rating rating={d.rating} />
      </div>
      <h3>{d.name}</h3>
      <p className="font-semibold text-base text-ink">{rupees(d.price)}</p>
      {!owner && <p>Restaurant {d.restaurant_id}</p>}
      {owner && (
        <p>
          {owner.name}
          {!owner.is_open && " · Closed"}
        </p>
      )}
      <p>
        {d.prep_minutes} min prep{d.jain_friendly && " · Jain friendly"}
      </p>
      {d.allergens.length > 0 && (
        <p>Listed allergens · {d.allergens.join(", ")}</p>
      )}
      {onInspect && (
        <button
          className="food-link"
          aria-label={"View details for " + d.name}
          onClick={() => onInspect(d)}
        >
          View details <ArrowRight size={17} />
        </button>
      )}
      {onAdd && (!restaurant || owner?.is_open) && (
        <button
          disabled={disabled}
          className="primary-action disabled:opacity-60"
          onClick={() =>
            onAdd({ restaurant_id: d.restaurant_id, dish_id: d.id })
          }
        >
          {adding === d.id ? "Adding…" : "Add"}
        </button>
      )}
    </article>
  );
}
export function DishGrid({
  items,
  ...actions
}: DishActions & { items: Dish[] }) {
  return (
    <div className="food-grid">
      {items.map((d) => (
        <DishCard key={d.id} dish={d} {...actions} />
      ))}
    </div>
  );
}
