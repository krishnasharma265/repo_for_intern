import { useAuth } from "@/stores/auth";
import { useCart, blocked } from "@/stores/cart";
import type { AddIntent } from "@/types/catalog";
import { diets } from "./catalogFormat";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, LoaderCircle, Search } from "lucide-react";
import {
  getRestaurant,
  getRestaurantMenu,
  getDish,
  searchRestaurants,
  searchDishes,
} from "@/api/catalog";
import type {
  Dish,
  Restaurant,
  Page,
  DishFilters,
  RestaurantFilters,
} from "@/types/catalog";
import { useCatalog } from "@/hooks/useCatalog";
import { RestaurantGrid, RestaurantCard, DishGrid, DishCard } from "./Cards";
import "@/styles/catalog.css";

function Feedback({ status, next }: { status: string; next: () => void }) {
  if (status === "loading")
    return (
      <div role="status">
        <p className="loading-inline py-3">
          <LoaderCircle className="spinner" aria-hidden /> Loading catalog…
        </p>
        <div aria-hidden className="food-grid">
          <div className="skeleton h-28" />
          <div className="skeleton h-28 max-sm:hidden" />
        </div>
      </div>
    );
  if (status === "error")
    return (
      <div
        role="alert"
        className="feedback tone-error flex flex-wrap items-center justify-between gap-2"
      >
        Couldn’t load the catalog.{" "}
        <button className="food-link" onClick={next}>
          Try again
        </button>
      </div>
    );
  return null;
}
function Results<T extends { id: string }>({
  load,
  children,
  label,
}: {
  load: (offset: number, signal: AbortSignal) => Promise<Page<T>>;
  children: (items: T[]) => ReactNode;
  label: string;
}) {
  const result = useCatalog<Page<T>>(async (signal, previous) => {
    const page = await load(
      previous ? previous.offset + previous.limit : 0,
      signal,
    );
    const items = new Map(previous?.items.map((item) => [item.id, item]));
    for (const item of page.items) items.set(item.id, item);
    return { ...page, items: [...items.values()] };
  });
  const { data, status, next } = result;
  return (
    <>
      {data &&
        (data.total === 0 ? (
          <p role="status" className="surface-card empty-state text-secondary">
            No {label} found. Try changing your filters.
          </p>
        ) : (
          <>
            <p
              role="status"
              className="mb-3 text-sm font-medium text-secondary"
            >
              {data.items.length} of {data.total} {label}
            </p>
            {children(data.items)}
            {data.offset + data.limit < data.total && status === "ready" && (
              <button
                className="outline-action mt-5 flex mx-auto"
                onClick={next}
              >
                Load more
              </button>
            )}
          </>
        ))}
      <Feedback {...result} />
    </>
  );
}

type Actions = { open: (id: string) => void; inspect: (dish: Dish) => void };
function useAdd() {
  const state = useCart();
  return {
    disabled:
      useAuth((s) => s.profile?.delivery_city_supported) === false ||
      !!blocked(state),
    adding: state.pending?.kind === "add" ? state.pending.dish_id : undefined,
    onAdd: (intent: AddIntent) =>
      void state.mutate({ kind: "add", ...intent, quantity: 1 }),
  };
}
function SearchPanel({
  city,
  restaurants,
  owner,
  open,
  inspect,
}: Actions & { city?: string; restaurants?: boolean; owner?: Restaurant }) {
  const add = useAdd();
  const [criteria, setCriteria] = useState({
    city: city ?? "",
    query: "",
    cuisine: "",
    diet: "",
    price: "",
    sort: "rating",
    onlyOpen: false,
  });
  const { query, cuisine, diet, price, sort, onlyOpen } = criteria;
  const common = { city: criteria.city, query, cuisine, limit: 12 };
  const places: RestaurantFilters = {
    ...common,
    sort_by: sort === "price" ? "price" : "rating",
    is_open: onlyOpen || undefined,
  };
  const food: DishFilters = {
    ...common,
    veg_type:
      diet === "veg" || diet === "egg" || diet === "nonveg" ? diet : undefined,
    max_price: price || undefined,
    sort_by:
      sort === "price_asc" || sort === "price_desc" || sort === "prep_time"
        ? sort
        : "rating",
  };
  const key = JSON.stringify(restaurants ? places : food);
  return (
    <>
      <form
        className="food-filters"
        onSubmit={(e) => {
          e.preventDefault();
          const values = new FormData(e.currentTarget);
          const read = (name: string) => String(values.get(name) ?? "").trim();
          setCriteria({
            city: read("city"),
            query: read("query"),
            cuisine: read("cuisine"),
            diet: read("diet"),
            price: read("price"),
            sort: read("sort"),
            onlyOpen: values.has("open"),
          });
        }}
      >
        <label>
          {restaurants ? "Restaurant or keyword" : "Dish name"}
          <input
            name="query"
            maxLength={150}
            type="search"
            placeholder={restaurants ? "All restaurants" : "All dishes"}
          />
        </label>
        {!owner && (
          <label>
            City
            <input name="city" defaultValue={city} placeholder="All cities" />
          </label>
        )}
        {restaurants ? (
          <>
            <label>
              Cuisine
              <input name="cuisine" placeholder="Any cuisine" />
            </label>
            <label className="flex items-center gap-2 min-h-11">
              <input type="checkbox" name="open" />
              Open only
            </label>
          </>
        ) : (
          <>
            <label>
              Diet
              <select name="diet">
                <option value="">All diets</option>
                {Object.entries(diets).map(([v, text]) => (
                  <option value={v} key={v}>
                    {text}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Max price (₹)
              <input
                type="number"
                name="price"
                min="0.01"
                step="0.01"
                placeholder="Any price"
              />
            </label>
          </>
        )}
        <label>
          Sort by
          <select name="sort">
            <option value="rating">Top rated</option>
            {restaurants ? (
              <option value="price">Price band</option>
            ) : (
              <>
                <option value="price_asc">Lowest price</option>
                <option value="price_desc">Highest price</option>
                <option value="prep_time">Prep time</option>
              </>
            )}
          </select>
        </label>
        <button className="primary-action">
          <Search size={17} />
          Search
        </button>
      </form>
      {restaurants ? (
        <Results
          key={key}
          label="restaurants"
          load={(offset, signal) =>
            searchRestaurants({ ...places, offset }, signal)
          }
        >
          {(items) => <RestaurantGrid items={items} onMenu={open} />}
        </Results>
      ) : (
        <>
          {!owner && (
            <p className="text-sm mb-2">
              Showing dishes from open restaurants.
            </p>
          )}
          <Results
            key={key}
            label="dishes"
            load={(offset, signal) =>
              owner
                ? getRestaurantMenu(owner.id, { ...food, offset }, signal)
                : searchDishes({ ...food, offset }, signal)
            }
          >
            {(items) => (
              <DishGrid
                {...add}
                items={items}
                restaurant={owner}
                onInspect={inspect}
              />
            )}
          </Results>
        </>
      )}
    </>
  );
}
function Menu({ id, ...actions }: Actions & { id: string }) {
  const result = useCatalog((signal) => getRestaurant(id, signal));
  return result.data ? (
    <>
      <RestaurantCard restaurant={result.data} />
      <h2 className="text-section font-bold mt-5">Menu</h2>
      <SearchPanel {...actions} owner={result.data} />
    </>
  ) : (
    <Feedback {...result} />
  );
}
function Details({
  selection,
  open,
}: {
  selection: Dish;
  open: (id: string) => void;
}) {
  const add = useAdd();
  const result = useCatalog(async (signal) => {
    const dish = await getDish(selection.id, signal);
    if (dish.restaurant_id !== selection.restaurant_id)
      throw new Error("Restaurant changed");
    return {
      dish,
      restaurant: await getRestaurant(dish.restaurant_id, signal),
    };
  });
  return result.data ? (
    <>
      <DishCard {...add} {...result.data} />
      <button
        className="food-link"
        onClick={() => open(selection.restaurant_id)}
      >
        Browse restaurant menu
      </button>
    </>
  ) : (
    <Feedback {...result} />
  );
}
export function Browse({ city, close }: { city?: string; close: () => void }) {
  const cart = useCart();
  const [restaurants, setRestaurants] = useState(true);
  const [place, setPlace] = useState<string>();
  const [dish, setDish] = useState<Dish>();
  const actions = {
    open: (id: string) => {
      setDish(undefined);
      setPlace(id);
    },
    inspect: setDish,
  };
  const back = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    back.current?.focus();
    back.current?.scrollIntoView?.({ block: "start" });
  }, [place, dish]);
  return (
    <section aria-label="Food catalog" className="flex min-h-0 flex-1 flex-col">
      {(blocked(cart) || cart.message) && (
        <p role="status" className="catalog-notice feedback tone-pending">
          {blocked(cart) ?? cart.message}
        </p>
      )}
      <div className="food-browser">
        <button
          ref={back}
          className="food-link"
          onClick={() =>
            dish ? setDish(undefined) : place ? setPlace(undefined) : close()
          }
        >
          <ArrowLeft size={17} />
          Back to {dish && place ? "menu" : place || dish ? "results" : "chat"}
        </button>
        <h1 className="font-bold text-page">
          {dish ? "Dish details" : place ? "Restaurant details" : "Browse food"}
        </h1>
        <p className="mb-4 text-sm text-secondary">
          Separate from Genie’s chat results
        </p>
        <div hidden={!!place || !!dish}>
          <div className="food-tabs">
            {["Restaurants", "Dishes"].map((name, i) => (
              <button
                key={name}
                aria-pressed={restaurants === (i === 0)}
                onClick={() => setRestaurants(i === 0)}
              >
                {name}
              </button>
            ))}
          </div>
          <SearchPanel
            key={String(restaurants)}
            restaurants={restaurants}
            city={city}
            {...actions}
          />
        </div>
        {place && (
          <div hidden={!!dish}>
            <Menu key={place} id={place} {...actions} />
          </div>
        )}
        {dish && <Details selection={dish} open={actions.open} />}
      </div>
    </section>
  );
}
