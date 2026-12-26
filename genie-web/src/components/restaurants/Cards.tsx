import { useAuth } from "@/stores/auth";
import { diets, rupees } from "./catalogFormat";
import { Store, Soup, Star, ArrowRight } from "lucide-react";
import type { Restaurant, Dish, AddIntent } from "@/types/catalog";

function Rating({ rating }: { rating: string }) {
  return (
    <span className="food-rating">
      <Star aria-hidden size={16} fill="currentColor" />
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
  const saved = useAuth((s) => s.profile?.city);
  return (
    <article className="food-card">
      <div className="food-top">
        <span className="food-icon">
          <Store aria-hidden size={20} />
        </span>
        <span
          className={
            r.is_open ? "status-badge tone-success" : "status-badge tone-error"
          }
        >
          {r.is_open ? "Open" : "Closed"}
        </span>
        <Rating rating={r.rating} />
      </div>
      <h3>{r.name}</h3>
      <p>
        {r.cuisine} · {r.city}
      </p>
      {saved && saved.toLowerCase() !== r.city.toLowerCase() && (
        <p className="feedback tone-warning">
          Saved delivery city: {saved}. Update your profile to order in {r.city}
          .
        </p>
      )}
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
  const saved = useAuth((s) => s.profile?.city);
  const owner = restaurant?.id === d.restaurant_id ? restaurant : undefined;
  const city = owner?.city ?? d.restaurant_city;
  return (
    <article className="food-card">
      <div className="food-top">
        <span className="food-icon">
          <Soup aria-hidden size={20} />
        </span>
        <span
          className={
            d.veg_type === "veg"
              ? "status-badge tone-success"
              : "status-badge tone-active"
          }
        >
          {diets[d.veg_type]}
        </span>
        <Rating rating={d.rating} />
      </div>
      <h3>{d.name}</h3>
      <p className="font-bold text-section text-ink tabular-nums">
        {rupees(d.price)}
      </p>
      {!owner && (
        <p>
          {d.restaurant_name || "Restaurant unavailable"}
          {city && " · " + city}
        </p>
      )}
      {saved && city && saved.toLowerCase() !== city.toLowerCase() && (
        <p className="feedback tone-warning">
          This restaurant is in {city}. Saved delivery city: {saved}. Update
          your profile before ordering here.
        </p>
      )}
      {owner && (
        <p>
          {owner.name} · {owner.city}
          {!owner.is_open && " · Closed"}
        </p>
      )}
      <p>
        {d.prep_minutes} min prep{d.jain_friendly && " · Jain friendly"}
      </p>
      {d.allergens.length === 0 && (
        <p>
          No allergens listed. Check with the restaurant if you have an allergy.
        </p>
      )}
      {d.allergens.length > 0 && (
        <p>Listed allergens · {d.allergens.join(", ")}</p>
      )}
      <div className="dish-actions">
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
            aria-busy={adding === d.id}
            className="primary-action min-w-20"
            onClick={() =>
              onAdd({ restaurant_id: d.restaurant_id, dish_id: d.id })
            }
          >
            {adding === d.id ? "Adding…" : "Add"}
          </button>
        )}
      </div>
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
