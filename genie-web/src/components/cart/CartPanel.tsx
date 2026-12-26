import { Link } from "react-router";
import { useCheckout, canReview } from "@/stores/checkout";
import { useAuth } from "@/stores/auth";
import { ShoppingBag, RefreshCw, Store, ArrowRight } from "lucide-react";
import { useState } from "react";
import { blocked, useCart } from "@/stores/cart";
import { rupees } from "@/components/restaurants/catalogFormat";
import { CartLine } from "./CartLine";

export function CartPanel({
  drawer = false,
  browse,
  close,
}: {
  drawer?: boolean;
  browse?: () => void;
  close?: () => void;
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
      className="cart-panel bg-surface wrap-anywhere overflow-y-auto"
    >
      <div className="flex items-center gap-2 px-4 py-2 shrink-0 border-b border-border">
        {!drawer && (
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <ShoppingBag size={20} />
            Your cart
          </h2>
        )}
        {cart && (
          <span className="status-badge tone-active">
            {cart.total_items} {cart.total_items === 1 ? "item" : "items"}
          </span>
        )}
        <button
          className="icon-action ml-auto"
          aria-busy={loading}
          aria-label="Refresh cart"
          title="Refresh cart"
          disabled={!!pending || loading}
          onClick={() => void refresh()}
        >
          <RefreshCw aria-hidden className={loading ? "spinner" : undefined} />
        </button>
      </div>
      <div className="cart-body flex flex-1 flex-col overflow-auto px-4 py-3 text-sm">
        <div role="status" className="grid gap-1 empty:hidden mb-2">
          {busy && (
            <p
              className={
                sync === "error"
                  ? "feedback tone-error"
                  : "feedback tone-pending"
              }
            >
              {busy}
            </p>
          )}
          {message && <p className="feedback tone-neutral">{message}</p>}
        </div>
        {loading && !cart && (
          <div aria-hidden className="skeleton h-24 shrink-0" />
        )}
        {sync === "error" && (
          <button className="outline-action" onClick={() => void refresh()}>
            Retry cart
          </button>
        )}
        {cart &&
          (cart.items.length === 0 ? (
            <div className="m-auto max-w-56 empty-state py-4">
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
                <button
                  className="secondary-action mx-auto mt-4"
                  onClick={browse}
                >
                  Explore food
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-semibold text-secondary">
                  <Store size={16} aria-hidden />
                  {cart.restaurant_name || "Restaurant unavailable"}
                  {cart.restaurant_city && " · " + cart.restaurant_city}
                </h3>
                <button
                  className="ghost-action danger shrink-0 text-sm px-1"
                  disabled={!!busy}
                  onClick={() => setConfirm(cart.version)}
                >
                  Clear cart
                </button>
              </div>
              {cart.items.some((item) => item.conflicts?.length) && (
                <p className="feedback tone-warning">
                  Review flagged items before checkout.{" "}
                  <Link className="underline" to="/profile" onClick={close}>
                    Update profile
                  </Link>
                </p>
              )}
              {confirm === cart.version && (
                <div
                  role="group"
                  aria-label="Confirm clearing cart"
                  className="bg-primary-soft rounded-control p-3"
                >
                  <p>Remove all items from your cart?</p>
                  <div className="flex justify-between gap-2">
                    <button onClick={() => setConfirm(undefined)}>
                      Keep items
                    </button>
                    <button
                      className="font-semibold text-error"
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
          className="primary-action m-4 shrink-0"
          onClick={() => void checkout.start()}
        >
          Check unresolved order
        </button>
      )}
      {cart && cart.items.length > 0 && (
        <footer className="shrink-0 border-t border-border px-4 py-4 bg-background">
          <div className="flex flex-wrap justify-between gap-2 text-section font-bold tabular-nums">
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
                className="primary-action mt-3 w-full"
                disabled={!canReview()}
                onClick={() => void checkout.start()}
              >
                Proceed to Checkout <ArrowRight aria-hidden size={18} />
              </button>
              {!session.session?.mcp && <p>Reconnect Genie to continue.</p>}
            </>
          )}
        </footer>
      )}
    </aside>
  );
}
