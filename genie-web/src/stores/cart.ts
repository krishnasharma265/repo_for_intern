import { create } from "zustand";
import { onAccountReset, useAuth } from "./auth";
import * as api from "@/api/cart";
import { parseCart, type Cart, type Mutation, type Sync } from "@/types/cart";
import type { GenieEvent } from "@/types/events";

type State = {
  checkout: boolean;
  cart?: Cart;
  sync: Sync;
  pending?: Mutation;
  genie: boolean;
  uncertain: boolean;
  lastSync?: number;
  message?: string;
  reviewGeneration: number;
};
type Actions = {
  refresh: () => Promise<void>;
  mutate: (change: Mutation) => Promise<void>;
  begin: () => void;
  event: (event: GenieEvent) => void;
  end: (interrupted: boolean) => void;
  reset: () => void;
};
const initial: State = {
  checkout: false,
  cart: undefined,
  sync: "idle",
  pending: undefined,
  genie: false,
  uncertain: false,
  lastSync: undefined,
  message: undefined,
  reviewGeneration: 0,
};
const writes = new Set([
  "add_cart_item",
  "update_cart_item",
  "remove_cart_item",
  "clear_cart",
]);
export function blocked(s: State) {
  if (s.checkout) return "Checkout in progress.";
  if (s.pending) return "Updating cart…";
  if (s.genie) return "Cart edits pause while Genie responds.";
  if (s.uncertain)
    return "A change may still finish. Check the cart before repeating it.";
  if (s.sync === "error") return "Cart unavailable. Refresh to continue.";
  if (s.sync !== "ready") return "Checking cart…";
}
export const useCart = create<State & Actions>((set, get) => {
  let read: AbortController | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let sequence = 0;
  let outstanding = false;
  let queued = false;
  function invalidate() {
    set({ reviewGeneration: get().reviewGeneration + 1 });
  }
  function accept(cart: Cart, source: "read" | "write" | "event") {
    const previous = get().cart;
    if (cart.user_id !== useAuth.getState().session?.user.id) return false;
    if (previous) {
      if (cart.id !== previous.id && source !== "read") return false;
      if (cart.id === previous.id && cart.version < previous.version)
        return false;
      if (
        cart.id === previous.id &&
        cart.version === previous.version &&
        source === "event"
      ) {
        return JSON.stringify(previous) === JSON.stringify(cart);
      }
      // Confirmation itself authorizes the subtotal without editing the cart.
      // A GET after an ambiguous POST can observe that single metadata change.
      const comparable =
        source === "read" && cart.authorized_budget === cart.subtotal
          ? { ...previous, authorized_budget: cart.authorized_budget }
          : previous;
      if (JSON.stringify(comparable) !== JSON.stringify(cart)) invalidate();
    }
    if (source === "event") {
      queued = false;
      read?.abort();
      read = undefined;
    }
    set({
      cart,
      sync: "ready",
      lastSync: Date.now(),
      uncertain: timer !== undefined || queued,
    });
    return true;
  }
  async function refresh() {
    if (!useAuth.getState().session || get().checkout || get().pending || read)
      return;
    const active = new AbortController();
    read = active;
    const generation = useAuth.getState().generation;
    set({ sync: get().cart ? "refreshing" : "loading" });
    try {
      const snapshot = await api.getCart(active.signal);
      if (read !== active || generation !== useAuth.getState().generation)
        return;
      if (!accept(snapshot, "read")) throw Error("Stale cart");
    } catch {
      if (read === active) {
        invalidate();
        set({ sync: "error" });
      }
    } finally {
      if (read === active) {
        read = undefined;
        if (queued) {
          queued = false;
          void refresh();
        }
      }
    }
  }
  function reconcile(delayed = false) {
    invalidate();
    set({ uncertain: true });
    if (delayed) {
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = undefined;
        if (read) queued = true;
        else void refresh();
      }, 1500);
    }
    if (read) queued = true;
    else void refresh();
  }
  return {
    ...initial,
    refresh,
    reset() {
      sequence++;
      read?.abort();
      read = undefined;
      clearTimeout(timer);
      timer = undefined;
      outstanding = false;
      queued = false;
      set(initial);
    },
    async mutate(change) {
      if (blocked(get()) || !get().cart || !useAuth.getState().session) return;
      const generation = useAuth.getState().generation;
      const id = ++sequence;
      const current = () =>
        id === sequence && generation === useAuth.getState().generation;
      invalidate();
      set({ pending: change, message: undefined });
      try {
        let cart: Cart;
        switch (change.kind) {
          case "add":
            cart = await api.addCartItem(change.dish_id, change.quantity);
            if (
              cart.restaurant_id !== change.restaurant_id ||
              !cart.items.some(
                (i) =>
                  i.dish_id === change.dish_id && i.quantity >= change.quantity,
              )
            )
              throw Error("Restaurant mismatch");
            break;
          case "update":
            cart = await api.updateCartItem(change.dish_id, change.quantity);
            if (
              !cart.items.some(
                (i) =>
                  i.dish_id === change.dish_id &&
                  i.quantity === change.quantity,
              )
            )
              throw Error("Quantity mismatch");
            break;
          case "remove":
            cart = await api.removeCartItem(change.dish_id);
            if (cart.items.some((i) => i.dish_id === change.dish_id))
              throw Error("Item remains");
            break;
          case "clear":
            cart = await api.clearCart();
            if (cart.items.length) throw Error("Cart still populated");
            break;
        }
        if (!current()) return;
        if (!accept(cart, "write")) throw Error("Cart changed");
        set({
          pending: undefined,
          message: change.kind === "add" ? "Added to cart." : undefined,
        });
      } catch (error) {
        if (!current()) return;
        const failure = api.mutationError(error);
        set({ pending: undefined, message: failure.message });
        if (failure.uncertain) reconcile(true);
        else await refresh();
      }
    },
    begin() {
      outstanding = false;
      set({ genie: true, message: undefined });
    },
    event(e) {
      switch (e.type) {
        case "checkout.invalidated":
        case "checkout.error":
          invalidate();
          break;
        case "tool.started":
          if (writes.has(e.data.tool_name)) {
            outstanding = true;
            invalidate();
          }
          break;
        case "tool.completed":
          if (!e.data.success && e.data.tool_name === "get_cart")
            void refresh();
          if (writes.has(e.data.tool_name)) outstanding = true;
          break;
        case "cart.updated": {
          const d = e.data;
          if (!writes.has(d.source) && d.source !== "get_cart") return;
          if (writes.has(d.source)) {
            outstanding = false;
            if (!get().cart) invalidate();
          }
          if (d.refresh_required && d.rejected) {
            // A rejected request cannot have committed. Keep the last snapshot.
            void refresh();
            return;
          }
          if (!d.refresh_required) {
            try {
              if (accept(parseCart(d.cart), "event")) return;
            } catch {
              /* Read Commerce below. */
            }
          }
          reconcile(!d.success && writes.has(d.source));
          break;
        }
      }
    },
    end(interrupted) {
      set({ genie: false });
      if (interrupted || outstanding) reconcile(true);
      outstanding = false;
    },
  };
});
onAccountReset(() => useCart.getState().reset());
