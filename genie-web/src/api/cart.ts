import { authenticated } from "@/stores/auth";
import { parseCart, dishId, quantity, type CartError } from "@/types/cart";
import { ApiError, type Options } from "./http";
async function request(
  path: string,
  method: Options["method"],
  signal?: AbortSignal,
  body?: unknown,
) {
  return parseCart(
    await authenticated.commerce("/cart" + path, { method, signal, body }),
  );
}
export const getCart = (signal?: AbortSignal) => request("", "GET", signal);
export const addCartItem = (id: string, n = 1, signal?: AbortSignal) =>
  request("/items", "POST", signal, {
    dish_id: dishId(id),
    quantity: quantity(n),
  });
export const updateCartItem = (id: string, n: number, signal?: AbortSignal) =>
  request("/items/" + dishId(id), "PATCH", signal, { quantity: quantity(n) });
export const removeCartItem = (id: string, signal?: AbortSignal) =>
  request("/items/" + dishId(id), "DELETE", signal);
export const clearCart = (signal?: AbortSignal) =>
  request("", "DELETE", signal);

export function mutationError(error: unknown): CartError {
  if (error instanceof ApiError) {
    const { status, detail } = error;
    if (status === 409) {
      const reason =
        detail && typeof detail === "object" && "message" in detail
          ? detail.message
          : detail;
      switch (reason) {
        case "Cart contains items from another restaurant":
          return {
            message:
              "Your cart contains food from another restaurant. Clear it first if you want to switch.",
            uncertain: false,
          };
        case "Restaurant is outside your delivery city":
          return {
            message: "This restaurant is outside your delivery city.",
            uncertain: false,
          };
        case "Dish violates recorded diet":
          return {
            message:
              "This dish conflicts with your saved diet. Choose another dish or check your profile.",
            uncertain: false,
          };
        case "Dish contains recorded allergens":
          return {
            message: "This dish conflicts with your recorded allergens.",
            uncertain: false,
          };
        case "Dish allergen information is unavailable":
          return {
            message: "Allergen information is unavailable for this dish.",
            uncertain: false,
          };
        default:
          return {
            message: "This restaurant or dish is unavailable.",
            uncertain: false,
          };
      }
    }
    if (status === 422)
      return {
        message: "Check the dish and quantity. Each dish allows 1 to 99.",
        uncertain: false,
      };
    if (status === 404)
      return {
        message: "This dish or cart item is unavailable.",
        uncertain: false,
      };
    if (status === 403)
      return {
        message: "You don’t have permission to change this cart.",
        uncertain: false,
      };
  }
  return {
    message: "Change unconfirmed. Check the cart before trying again.",
    uncertain: true,
  };
}
