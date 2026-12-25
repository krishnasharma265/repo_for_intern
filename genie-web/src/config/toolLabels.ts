import {
  Store,
  MapPin,
  BookOpen,
  Search,
  Utensils,
  ShoppingBag,
  ShoppingCart,
  ListRestart,
  MinusCircle,
  Trash2,
  ClipboardList,
  ReceiptText,
  Package,
  Truck,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

function operation(
  category:
    | "Restaurants"
    | "Menu"
    | "Dishes"
    | "Cart"
    | "Checkout"
    | "Orders"
    | "Genie",
  icon: LucideIcon,
  label: string,
  running: string,
  success: string,
  failure: string,
  mutation = false,
) {
  return { category, icon, label, running, success, failure, mutation };
}
// Presentation only. Execution permissions belong to Genie and MCP.
export const toolLabels = {
  search_restaurants: operation(
    "Restaurants",
    Store,
    "Restaurant search",
    "Finding restaurants",
    "Restaurant search completed.",
    "Couldn’t search restaurants.",
  ),
  get_restaurant: operation(
    "Restaurants",
    MapPin,
    "Restaurant details",
    "Viewing restaurant",
    "Restaurant details retrieved.",
    "Couldn’t retrieve restaurant details.",
  ),
  get_restaurant_menu: operation(
    "Menu",
    BookOpen,
    "Restaurant menu",
    "Viewing restaurant menu",
    "Menu request completed.",
    "Couldn’t retrieve the menu.",
  ),
  search_dishes: operation(
    "Dishes",
    Search,
    "Dish search",
    "Searching dishes",
    "Dish search completed.",
    "Couldn’t search for dishes.",
  ),
  get_dish: operation(
    "Dishes",
    Utensils,
    "Dish details",
    "Checking dish details",
    "Dish details retrieved.",
    "Couldn’t retrieve dish details.",
  ),
  get_cart: operation(
    "Cart",
    ShoppingBag,
    "Cart review",
    "Checking cart",
    "Cart request completed.",
    "Couldn’t read your cart.",
  ),
  add_cart_item: operation(
    "Cart",
    ShoppingCart,
    "Add to cart",
    "Adding item to cart",
    "Genie added an item to your cart.",
    "Couldn’t confirm the addition.",
    true,
  ),
  update_cart_item: operation(
    "Cart",
    ListRestart,
    "Quantity change",
    "Updating cart",
    "Genie updated the quantity.",
    "Couldn’t confirm the new quantity.",
    true,
  ),
  remove_cart_item: operation(
    "Cart",
    MinusCircle,
    "Remove from cart",
    "Removing item",
    "Genie removed an item from your cart.",
    "Couldn’t confirm item removal.",
    true,
  ),
  clear_cart: operation(
    "Cart",
    Trash2,
    "Clear cart",
    "Clearing cart",
    "Genie cleared your cart.",
    "Couldn’t confirm that the cart was cleared.",
    true,
  ),
  preview_checkout: operation(
    "Checkout",
    ClipboardList,
    "Order preview",
    "Preparing checkout",
    "Preview request completed. This does not place an order.",
    "Couldn’t retrieve an order preview.",
  ),
  get_orders: operation(
    "Orders",
    ReceiptText,
    "Order history",
    "Finding orders",
    "Order history request completed.",
    "Couldn’t retrieve past orders.",
  ),
  get_order: operation(
    "Orders",
    Package,
    "Order details",
    "Viewing order",
    "Order details retrieved.",
    "Couldn’t retrieve order details.",
  ),
  get_order_status: operation(
    "Orders",
    Truck,
    "Order status",
    "Checking delivery status",
    "Order status retrieved.",
    "Couldn’t retrieve the latest status.",
  ),
};
export type ToolName = keyof typeof toolLabels | "unknown";
export function canonicalName(value: unknown): ToolName {
  return typeof value === "string" && Object.hasOwn(toolLabels, value)
    ? (value as keyof typeof toolLabels)
    : "unknown";
}
const fallback = operation(
  "Genie",
  Sparkles,
  "Genie operation",
  "Working on your request",
  "Operation completed.",
  "The operation failed.",
);
export function presentation(name: ToolName) {
  return name === "unknown" ? fallback : toolLabels[name];
}
