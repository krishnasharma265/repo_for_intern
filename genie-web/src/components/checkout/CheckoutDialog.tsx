import { orderLabels } from "@/config/orderStatus";
import { useLayoutEffect, useRef, useState, useEffect } from "react";
import { CheckCircle2, MapPin, X, ShoppingBag } from "lucide-react";
import { useNavigate } from "react-router";
import { useCheckout, critical, canReview } from "@/stores/checkout";
import { useCart } from "@/stores/cart";
import { useAuth } from "@/stores/auth";
import { rupees } from "@/components/restaurants/catalogFormat";
import type { Preview, Receipt } from "@/types/checkout";
import "@/styles/checkout.css";

function CheckoutItems({ items }: { items: Preview["items"] }) {
  return (
    <ul className="divide-y divide-border">
      {items.map((i) => (
        <li className="py-3 flex justify-between gap-3" key={i.id}>
          <div>
            <strong>{i.name}</strong>
            <p className="text-sm text-zinc-600">
              {i.quantity} × {rupees(i.unit_price)}
            </p>
          </div>
          <strong>{rupees(i.total_price)}</strong>
        </li>
      ))}
    </ul>
  );
}
function CheckoutExpiry({ expires }: { expires: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.ceil((expires - now) / 1000);
  return (
    <p className="text-sm">
      {seconds > 0
        ? "Confirmation valid for " +
          Math.floor(seconds / 60) +
          ":" +
          String(seconds % 60).padStart(2, "0")
        : "Confirmation window ended. Waiting for the order result."}
    </p>
  );
}
function OriginalApproval({ expires }: { expires: number }) {
  const [ended, setEnded] = useState(() => expires <= Date.now());
  useEffect(() => {
    const timer = setTimeout(
      () => setEnded(true),
      Math.max(0, expires - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [expires]);
  if (ended)
    return (
      <p role="status">
        The original approval expired. Check order status before another
        purchase.
      </p>
    );
  return (
    <button
      disabled={!canReview()}
      onClick={() => void useCheckout.getState().reviewOriginal()}
    >
      Review original approval
    </button>
  );
}
function CheckoutReview({ p }: { p: Preview }) {
  const { phase, consent, extra, approve, genie } = useCheckout();
  const city = useAuth((s) => s.profile?.city);
  return (
    <>
      <div className="bg-orange-50 p-4 rounded-card">
        <p className="text-primary-edge font-semibold flex items-center gap-2">
          <MapPin size={18} />
          Deliver to
        </p>
        <p className="mt-1">
          {p.delivery_address} · {city}
        </p>
      </div>
      <h3 className="mt-5 font-semibold flex items-center gap-2">
        <ShoppingBag size={18} />
        Restaurant {p.restaurant_id}
      </h3>
      <CheckoutItems items={p.items} />
      <div className="border-t border-border pt-3 flex justify-between">
        <span>Subtotal</span>
        {rupees(p.subtotal)}
      </div>
      {p.budget_exceeded && (
        <p className="text-primary-edge mt-2">Above your profile budget</p>
      )}
      <p className="mt-4 text-sm text-zinc-600">
        {genie && "Genie prepared this review. "}Simulated order · No payment
        will be taken.
      </p>
      <fieldset disabled={phase !== "review"} className="mt-3 text-sm">
        <legend className="sr-only">Order approval</legend>
        <label>
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => approve(e.target.checked)}
          />
          I approve these items, delivery address and total of{" "}
          {rupees(p.total_amount)}.
        </label>
        {p.requires_extra_confirmation && (
          <label className="bg-orange-50 p-3 rounded-control">
            <input
              type="checkbox"
              checked={extra}
              onChange={(e) => approve(e.target.checked, true)}
            />
            This order exceeds ₹2,000. I separately approve the high-value
            order.
          </label>
        )}
      </fieldset>
    </>
  );
}
function OrderSuccess({ order: o }: { order: Receipt }) {
  return (
    <>
      <CheckCircle2 className="text-green-700 mb-3" size={36} />
      <p className="font-semibold">
        Restaurant {o.restaurant_id} · {orderLabels[o.status].label}
      </p>
      <p className="text-sm text-zinc-600 mt-1">Order {o.id}</p>
      <p className="my-4">
        {o.delivery_address} · {o.delivery_city}
      </p>
      {!orderLabels[o.status].terminal && (
        <p>
          {o.eta_minutes
            ? "Estimated duration · " + o.eta_minutes + " min"
            : "Estimate unavailable"}
        </p>
      )}
      <CheckoutItems
        items={o.items.map((i) => ({
          ...i,
          name: i.dish_name,
          total_price: i.subtotal,
        }))}
      />
      <p className="font-bold text-lg">
        Order total · {rupees(o.total_amount)}
      </p>
      <p className="text-sm mt-4">Simulated order. No payment was taken.</p>
    </>
  );
}
type Props = { leave: (browse: boolean) => void; profile: () => void };
export function CheckoutDialog(props: Props) {
  const open = useCheckout((s) => s.open);
  return open ? <ReviewModal {...props} /> : null;
}
function ReviewModal({ leave, profile }: Props) {
  const s = useCheckout();
  const cart = useCart();
  const auth = useAuth();
  const navigate = useNavigate();
  const ref = useRef<HTMLDialogElement>(null);
  const working = critical(s.phase);
  const unknown = s.phase === "checking" || s.phase === "unknown";
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const previous = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    if (!working && !unknown) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [working, unknown]);
  useEffect(() => {
    if (s.phase !== "review" || !s.expires) return;
    const timer = setTimeout(s.invalidate, Math.max(0, s.expires - Date.now()));
    return () => clearTimeout(timer);
  }, [s.phase, s.expires, s.invalidate]);
  const title = s.order
    ? "Order placed"
    : unknown
      ? "Order status unknown"
      : s.phase === "expired"
        ? "Confirmation expired"
        : s.phase === "invalidated"
          ? "Checkout changed"
          : s.genie
            ? "Genie checkout review"
            : "Review checkout";
  function view(path: string) {
    s.close();
    profile();
    navigate(path);
  }
  const ready = canReview();
  return (
    <dialog
      ref={ref}
      aria-labelledby="checkout-title"
      className="checkout"
      onCancel={(e) => {
        e.preventDefault();
        s.close();
      }}
    >
      <header className="flex justify-between items-center border-b border-border">
        <h2 id="checkout-title" className="font-bold text-xl">
          {title}
        </h2>
        <button
          className="icon-action"
          disabled={working}
          aria-label="Close checkout"
          onClick={s.close}
        >
          <X />
        </button>
      </header>
      <section
        key={s.phase === "success" ? "receipt" : "review"}
        className="min-h-0 overflow-y-auto"
      >
        {s.phase === "loading" && <p role="status">Loading checkout…</p>}
        {s.preview && s.expires && !working && (
          <>
            <p>
              Use the same approval to retrieve the existing order or place it
              if the first request did not succeed.
            </p>
            <CheckoutExpiry expires={s.expires} />
          </>
        )}
        {s.preview && <CheckoutReview p={s.preview} />}
        {s.order && <OrderSuccess order={s.order} />}
        {(s.order || unknown) && (
          <div className="order-row mt-3">
            {s.order && (
              <button
                className="primary-action"
                onClick={() => view("/orders/" + s.order?.id)}
              >
                Track Order
              </button>
            )}
            <button className="food-link" onClick={() => view("/orders")}>
              View Orders
            </button>
          </div>
        )}
        {s.error && <p role="alert">{s.error}</p>}
        {unknown && (
          <div role="status">
            <p>
              Your order may have been placed. Don’t order again. Check the
              result here before leaving this session. Reloading, logout or
              session expiry clears recovery information.
            </p>
            <p className="mt-3">
              {s.phase === "checking"
                ? "Checking recent orders…"
                : "No verified result yet. Check again or contact support before another purchase."}
            </p>
          </div>
        )}
      </section>
      <footer className="border-t border-border grid gap-3">
        {s.preview && (
          <>
            <div className="flex justify-between flex-wrap gap-2 text-lg font-bold">
              <span>Final total</span>
              {rupees(s.preview.total_amount)}
            </div>
            {working ? (
              <div role="status">
                {s.phase === "placing"
                  ? "Placing order…"
                  : "Confirming approval…"}{" "}
                Keep this window open.
                {s.expires && <CheckoutExpiry expires={s.expires} />}
              </div>
            ) : (
              <button
                className="primary-action disabled:opacity-50"
                disabled={
                  !ready ||
                  !s.consent ||
                  (s.preview.requires_extra_confirmation && !s.extra)
                }
                onClick={() => void s.submit()}
              >
                {s.expires
                  ? "Retry original placement"
                  : "Confirm & Place Order"}
              </button>
            )}
          </>
        )}
        {s.error &&
          (s.missing ? (
            <button
              className="primary-action"
              onClick={() => {
                s.close();
                profile();
                navigate("/profile", { state: { checkout: true } });
              }}
            >
              Complete profile
            </button>
          ) : ready ? (
            <button className="primary-action" onClick={() => void s.start()}>
              Refresh checkout
            </button>
          ) : (
            <button onClick={s.close}>
              {!auth.session?.mcp
                ? "Reconnect Genie"
                : cart.sync === "error"
                  ? "Return to retry cart"
                  : "Return to cart"}
            </button>
          ))}
        {s.phase === "unknown" && s.expires && (
          <OriginalApproval expires={s.expires} />
        )}
        {s.phase === "unknown" && (
          <button className="primary-action" onClick={() => void s.check()}>
            Check order status
          </button>
        )}
        {s.order && (
          <>
            <button
              className="primary-action"
              onClick={() => {
                s.close();
                leave(true);
              }}
            >
              Continue browsing
            </button>
            <button
              onClick={() => {
                s.close();
                leave(false);
              }}
            >
              Return to Genie
            </button>
          </>
        )}
      </footer>
    </dialog>
  );
}
