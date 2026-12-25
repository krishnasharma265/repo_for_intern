import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  credentials,
  deferredResponse,
  mockLogin,
  reset,
} from "./authFixtures";
import { useAuth } from "@/stores/auth";
import * as api from "@/api/catalog";
import { Browse } from "@/components/restaurants/Browse";
import { DishCard, RestaurantCard } from "@/components/restaurants/Cards";
import type { Dish, Restaurant } from "@/types/catalog";

const restaurant: Restaurant = {
  id: "R1",
  name: "Garden",
  city: "Pune",
  cuisine: "Indian",
  description: "Test",
  rating: "4.5",
  price_band: 1,
  lat: 18,
  lng: 73,
  is_open: true,
  open_hours: "09-21",
};
const other = { ...restaurant, id: "R2", name: "Kitchen" };
const dish: Dish = {
  id: "D1",
  restaurant_id: "R1",
  name: "Paneer",
  veg_type: "veg",
  price: "123456.70",
  rating: "4.0",
  allergens: ["Milk"],
  jain_friendly: false,
  prep_minutes: 10,
};
const places = (...restaurants: Restaurant[]) => ({
  restaurants,
  total: restaurants.length,
  offset: 0,
  limit: 12,
});
const meals = (...dishes: Dish[]) => ({
  dishes,
  total: dishes.length,
  offset: 0,
  limit: 12,
});
const mock = vi.fn<typeof fetch>();
const reply = (value: unknown) =>
  mock.mockResolvedValueOnce(Response.json(value));
const browse = () =>
  render(
    <StrictMode>
      <Browse close={vi.fn()} />
    </StrictMode>,
  );
const click = async (name: string) =>
  fireEvent.click(await screen.findByRole("button", { name }));
beforeEach(async () => {
  mockLogin();
  await useAuth.getState().login(credentials);
  vi.stubGlobal("fetch", mock.mockReset());
});
afterEach(reset);
it("uses Commerce credentials, repeated parameters and precise filters", async () => {
  reply(meals());
  expect(
    (
      await api.searchDishes({
        query: " ",
        city: " Pune ",
        veg_type: "veg",
        exclude_allergens: ["milk", "soy"],
        max_price: "180.50",
        min_price: "0",
        jain_friendly: false,
        offset: 0,
      })
    ).items,
  ).toEqual([]);
  const [path, opts] = mock.mock.calls[0]!;
  expect(path).toBe(
    "/api/commerce/dishes/search?city=Pune&veg_type=veg&exclude_allergens=milk&exclude_allergens=soy&max_price=180.50&min_price=0&jain_friendly=false&offset=0",
  );
  expect(
    new Headers(opts?.headers).get("Authorization") ===
      "Bearer " + useAuth.getState().session?.commerce.value,
  ).toBe(true);
});
it("reads both details and a restaurant-scoped menu", async () => {
  reply(restaurant);
  reply(meals(dish));
  reply(dish);
  expect(await api.getRestaurant("R1")).toEqual(restaurant);
  expect((await api.getRestaurantMenu("R1")).items).toEqual([dish]);
  expect(await api.getDish("D1")).toEqual(dish);
  expect(mock.mock.calls.map(([url]) => url)).toEqual([
    "/api/commerce/restaurants/R1",
    "/api/commerce/restaurants/R1/menu",
    "/api/commerce/dishes/D1",
  ]);
});
it.each([
  { price: 180 },
  { price: "1e4" },
  { veg_type: "VEG" },
  { rating: "9" },
  { id: "D2" },
  { allergens: [1] },
])("rejects malformed or mismatched dishes %o", async (fields) => {
  reply({ ...dish, ...fields });
  await expect(api.getDish("D1")).rejects.toMatchObject({
    kind: "invalid-response",
  });
});
it("rejects wrong ownership, unsafe paths and malformed pages", async () => {
  reply(meals(dish));
  reply({ ...places(restaurant), offset: 2 });
  await expect(api.getRestaurantMenu("R2")).rejects.toMatchObject({
    kind: "invalid-response",
  });
  await expect(api.searchRestaurants()).rejects.toMatchObject({
    kind: "invalid-response",
  });
  await expect(api.getRestaurant("../users")).rejects.toMatchObject({
    kind: "invalid-response",
  });
  expect(mock).toHaveBeenCalledTimes(2);
});
it("loads once and appends the next page", async () => {
  reply({ ...places(restaurant), limit: 1, total: 2 });
  reply({ ...places(other), limit: 1, total: 2, offset: 1 });
  browse();
  await click("Load more");
  await screen.findByText("Kitchen");
  expect(screen.getByText("Garden")).toBeVisible();
  expect(mock).toHaveBeenCalledTimes(2);
  expect(mock.mock.calls[1]![0]).toContain("offset=1");
});
it("cancels stale searches even when the transport resolves late", async () => {
  const old = deferredResponse();
  mock.mockReturnValueOnce(old.promise);
  reply(places());
  browse();
  expect(screen.getByText(/Loading catalog/)).toHaveTextContent("Loading");
  await waitFor(() => expect(mock).toHaveBeenCalledOnce());
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "absent" },
  });
  await click("Search");
  await screen.findByText(/No restaurants/);
  expect(mock.mock.calls[0]![1]?.signal?.aborted).toBe(true);
  await act(async () => old.resolve(Response.json(places(restaurant))));
  expect(screen.queryByText("Garden")).toBeNull();
});
it("cancels on account reset", async () => {
  const pending = deferredResponse();
  mock.mockReturnValueOnce(pending.promise);
  browse();
  await waitFor(() => expect(mock).toHaveBeenCalledOnce());
  await act(async () => {
    useAuth.getState().logout();
    pending.resolve(Response.json(places(restaurant)));
  });
  expect(mock.mock.calls[0]![1]?.signal?.aborted).toBe(true);
  expect(screen.queryByText("Garden")).toBeNull();
});
it("keeps late menu responses out of another restaurant", async () => {
  const old = deferredResponse();
  reply(places(restaurant, other));
  reply(restaurant);
  mock.mockReturnValueOnce(old.promise);
  reply(other);
  reply(meals());
  browse();
  await click("View menu at Garden");
  await waitFor(() => expect(mock).toHaveBeenCalledTimes(3));
  await click("Back to results");
  await click("View menu at Kitchen");
  await screen.findByText(/No dishes/);
  await act(async () => old.resolve(Response.json(meals(dish))));
  expect(screen.queryByText("Paneer")).toBeNull();
  expect(mock.mock.calls[2]![1]?.signal?.aborted).toBe(true);
});
it("recovers from network failure and displays the menu", async () => {
  mock.mockRejectedValueOnce(Error("private"));
  reply(places(restaurant));
  reply(restaurant);
  reply(meals(dish));
  browse();
  expect(await screen.findByRole("alert")).not.toHaveTextContent("private");
  await click("Try again");
  await click("View menu at Garden");
  expect(await screen.findByText("Paneer")).toBeVisible();
  expect(screen.getByText("₹1,23,456.70")).toBeVisible();
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.queryByText("Add")).toBeDisabled();
});
it("keeps closed restaurants browsable and only emits verified add identifiers for an open owner", async () => {
  const closed = { ...restaurant, is_open: false };
  const add = vi.fn();
  const { rerender } = render(
    <>
      <RestaurantCard restaurant={closed} onMenu={vi.fn()} />
      <DishCard dish={dish} restaurant={closed} onAdd={add} />
    </>,
  );
  expect(
    screen.getByRole("button", { name: "View menu at Garden" }),
  ).toBeEnabled();
  expect(screen.queryByText("Add")).toBeNull();
  expect(screen.getByText("Vegetarian")).toBeVisible();
  rerender(
    <DishCard
      dish={{ ...dish, veg_type: "nonveg" }}
      restaurant={restaurant}
      onAdd={add}
    />,
  );
  expect(screen.getByText("Non-vegetarian")).toBeVisible();
  await click("Add");
  expect(add).toHaveBeenCalledWith({ restaurant_id: "R1", dish_id: "D1" });
});
