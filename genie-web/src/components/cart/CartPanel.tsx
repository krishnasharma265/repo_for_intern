import { useCheckout, canReview } from "@/stores/checkout";
import { useAuth } from "@/stores/auth";
import { ShoppingBag, RefreshCw } from "lucide-react";
import { useState } from "react";
import { blocked, useCart } from "@/stores/cart";
import { rupees } from "@/components/restaurants/catalogFormat";
import { CartLine } from "./CartLine";

export function CartPanel({
  drawer = false,
  browse,
}: {
  drawer?: boolean;
  browse?: () => void;
}) {
  const state = useCart();
  const checkout = useCheckout();
  const unresolved = ["unknown", "checking"].includes(checkout.phase);
  const session = useAuth();

  const { cart, sync, message, pending, refresh, mutate } = state;
  const [confirm, setConfirm] = useState<number>();
  const busy = blocked(state);
  const loading = sync === "refreshing" || sync === "loading";
  return (
    <aside
      aria-label="Shopping cart"
      className="cart-panel bg-surface wrap-anywhere"
    >
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border">
        {!drawer && (
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <ShoppingBag size={20} />
            Your cart
          </h2>
        )}
        {cart && (
          <span className="text-xs font-semibold bg-orange-100 text-primary-edge rounded-full px-2 py-1">
            {cart.total_items} {cart.total_items === 1 ? "item" : "items"}
          </span>
        )}
        <button
          className="icon-action ml-auto"
          aria-label="Refresh cart"
          title="Refresh cart"
          disabled={!!pending || loading}
          onClick={() => void refresh()}
        >
          <RefreshCw size={17} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-auto px-5 py-3 text-sm">
        <div role="status" className="text-primary-edge font-medium">
          {busy && <p className="pb-2">{busy}</p>}
          {message && <p className="pb-2">{message}</p>}
        </div>
        {sync === "error" && (
          <button className="food-link" onClick={() => void refresh()}>
            Retry cart
          </button>
        )}
        {cart &&
          (cart.items.length === 0 ? (
            <div className="m-auto max-w-56 text-center py-4">
              <img
                className="mx-auto mb-4 w-32"
                src="/bag.svg"
                alt=""
                width="180"
                height="144"
              />
              <h3 className="font-semibold text-base">Your cart is empty</h3>
              <p className="mt-2 text-secondary">
                Explore the menu or ask Genie to find a dish.
              </p>
              {browse && (
                <button className="food-link mx-auto mt-2" onClick={browse}>
                  Explore food
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">
                  Restaurant {cart.restaurant_id}
                </h3>
                <button
                  className="food-link shrink-0"
                  disabled={!!busy}
                  onClick={() => setConfirm(cart.version)}
                >
                  Clear cart
                </button>
              </div>
              {confirm === cart.version && (
                <div
                  role="group"
                  aria-label="Confirm clearing cart"
                  className="bg-orange-50 rounded-control p-3"
                >
                  <p>Remove all items from your cart?</p>
                  <div className="flex justify-between gap-2">
                    <button onClick={() => setConfirm(undefined)}>
                      Keep items
                    </button>
                    <button
                      className="font-semibold text-red-800"
                      disabled={!!busy}
                      onClick={() => {
                        setConfirm(undefined);
                        void mutate({ kind: "clear" });
                      }}
                    >
                      Yes, clear cart
                    </button>
                  </div>
                </div>
              )}
              <ul>
                {cart.items.map((item) => (
                  <CartLine key={item.id} item={item} />
                ))}
              </ul>
            </>
          ))}
      </div>
      {unresolved && (
        <button
          className="primary-action m-4"
          onClick={() => void checkout.start()}
        >
          Check unresolved order
        </button>
      )}
      {cart && cart.items.length > 0 && (
        <footer className="border-t border-border px-5 py-4">
          <div className="flex flex-wrap justify-between gap-2 font-semibold">
            <span>Subtotal</span>
            <span>{rupees(cart.subtotal)}</span>
          </div>
          {(busy || sync === "error") && (
            <p className="text-xs text-secondary">Last confirmed subtotal</p>
          )}
          {cart.budget_exceeded && (
            <p className="text-sm text-primary-edge">
              Above your profile budget
            </p>
          )}
          {!unresolved && (
            <>
              <button
                className="primary-action mt-3 w-full disabled:opacity-50"
                disabled={!canReview()}
                onClick={() => void checkout.start()}
              >
                Proceed to Checkout
              </button>
              {!session.session?.mcp && <p>Reconnect Genie to continue.</p>}
            </>
          )}
        </footer>
      )}
    </aside>
  );
}
