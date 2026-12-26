export type Restaurant = {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: string;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  distance_km?: number | null;
};
export type Diet = "veg" | "egg" | "nonveg";
export type Dish = {
  id: string;
  restaurant_id: string;
  restaurant_name?: string;
  restaurant_city?: string;
  name: string;
  veg_type: Diet;
  jain_friendly: boolean;
  allergens: string[];
  price: string;
  prep_minutes: number;
  rating: string;
};
type Common = {
  query?: string;
  city?: string;
  cuisine?: string;
  min_rating?: string;
  is_open?: boolean;
  limit?: number;
  offset?: number;
};
export type RestaurantFilters = Common & {
  price_band?: number;
  latitude?: number;
  longitude?: number;
  radius_km?: number;
  sort_by?: "rating" | "price" | "distance";
};
export type DishFilters = Common & {
  restaurant_id?: string;
  veg_type?: Diet;
  jain_friendly?: boolean;
  exclude_allergens?: string[];
  min_price?: string;
  max_price?: string;
  max_prep_minutes?: number;
  sort_by?: "rating" | "price_asc" | "price_desc" | "prep_time";
};
export type MenuFilters = Omit<DishFilters, "restaurant_id" | "is_open">;
export type Page<T> = {
  items: T[];
  total: number;
  limit: number;
  offset: number;
};
export type AddIntent = Pick<Dish, "restaurant_id"> & { dish_id: string };
