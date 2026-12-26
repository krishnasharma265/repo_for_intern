import { authenticated } from "@/stores/auth";
import { ApiError } from "./http";
import type {
  Restaurant,
  Dish,
  RestaurantFilters,
  DishFilters,
  MenuFilters,
  Page,
} from "@/types/catalog";

function check(condition: unknown): asserts condition {
  if (!condition) throw new ApiError("invalid-response");
}
function record(value: unknown): asserts value is Record<string, unknown> {
  check(value && typeof value === "object" && !Array.isArray(value));
}
function id(value: unknown) {
  check(typeof value === "string" && /^[\w-]+$/.test(value));
  return value;
}
function natural(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
}
function base(value: unknown): asserts value is Record<string, unknown> {
  record(value);
  id(value.id);
  check(
    typeof value.name === "string" &&
      value.name.trim() &&
      typeof value.rating === "string" &&
      /^(?:[0-4](?:\.\d+)?|5(?:\.0+)?)$/.test(value.rating),
  );
}
function restaurant(value: unknown): Restaurant {
  base(value);
  check(
    [value.city, value.cuisine, value.description, value.open_hours].every(
      (v) => typeof v === "string",
    ) &&
      typeof value.is_open === "boolean" &&
      natural(value.price_band) &&
      value.price_band > 0 &&
      typeof value.lat === "number" &&
      Math.abs(value.lat) <= 90 &&
      typeof value.lng === "number" &&
      Math.abs(value.lng) <= 180 &&
      (value.distance_km == null ||
        (typeof value.distance_km === "number" &&
          Number.isFinite(value.distance_km) &&
          value.distance_km >= 0)),
  );
  return value as Restaurant;
}
function dish(value: unknown): Dish {
  base(value);
  id(value.restaurant_id);
  for (const field of [value.restaurant_name, value.restaurant_city])
    check(field === undefined || typeof field === "string");
  check(
    typeof value.price === "string" &&
      /^\d+(?:\.\d{1,2})?$/.test(value.price) &&
      natural(value.prep_minutes) &&
      typeof value.jain_friendly === "boolean" &&
      Array.isArray(value.allergens) &&
      value.allergens.every((v) => typeof v === "string") &&
      typeof value.veg_type === "string" &&
      ["veg", "egg", "nonveg"].includes(value.veg_type),
  );
  return value as Dish;
}
async function page<T extends Restaurant | Dish>(
  path: string,
  filters: RestaurantFilters | DishFilters,
  key: "restaurants" | "dishes",
  parse: (v: unknown) => T,
  signal?: AbortSignal,
): Promise<Page<T>> {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item != null && String(item).trim())
        params.append(name, String(item).trim());
    }
  }
  const raw = await authenticated.commerce(
    path + (params.size ? "?" + params : ""),
    { signal },
  );
  record(raw);
  const { total, limit, offset } = raw;
  const rows = raw[key];
  check(
    natural(total) &&
      natural(limit) &&
      limit > 0 &&
      limit <= 100 &&
      natural(offset) &&
      offset === (filters.offset ?? 0) &&
      Array.isArray(rows) &&
      rows.length <= limit &&
      rows.length === Math.min(limit, Math.max(total - offset, 0)),
  );
  const items = rows.map(parse);
  check(new Set(items.map((item) => item.id)).size === items.length);
  return { items, total, limit, offset };
}
export function searchRestaurants(
  filters: RestaurantFilters = {},
  signal?: AbortSignal,
) {
  return page("/restaurants", filters, "restaurants", restaurant, signal);
}
export async function getRestaurant(key: string, signal?: AbortSignal) {
  const data = restaurant(
    await authenticated.commerce("/restaurants/" + id(key), { signal }),
  );
  check(data.id === key);
  return data;
}
export async function searchDishes(
  filters: DishFilters = {},
  signal?: AbortSignal,
) {
  const data = await page("/dishes/search", filters, "dishes", dish, signal);
  check(
    !filters.restaurant_id ||
      data.items.every((d) => d.restaurant_id === filters.restaurant_id),
  );
  return data;
}
export async function getRestaurantMenu(
  key: string,
  filters: MenuFilters = {},
  signal?: AbortSignal,
) {
  const data = await page(
    "/restaurants/" + id(key) + "/menu",
    filters,
    "dishes",
    dish,
    signal,
  );
  check(data.items.every((d) => d.restaurant_id === key));
  return data;
}
export async function getDish(key: string, signal?: AbortSignal) {
  const data = dish(
    await authenticated.commerce("/dishes/" + id(key), { signal }),
  );
  check(data.id === key);
  return data;
}

export async function deliveryCities(signal: AbortSignal) {
  const values = await authenticated.commerce("/restaurants/locations/cities", {
    signal,
  });
  check(
    Array.isArray(values) &&
      values.every((city: unknown) => typeof city === "string" && city.trim()),
  );
  return values as string[];
}
