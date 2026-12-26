import { useLayoutEffect, useRef } from "react";
import { Link, useParams, useLocation } from "react-router";
import { ArrowLeft, RefreshCw, MapPin } from "lucide-react";
import { getOrder } from "@/api/orders";
import { useAuth } from "@/stores/auth";
import type { OrderDetails } from "@/types/checkout";
import { useCatalog } from "@/hooks/useCatalog";
import { useOrderStatus } from "@/hooks/useOrderStatus";
import { orderLabels, when } from "@/config/orderStatus";
import { OrderLoading, RestaurantName } from "@/components/orders/OrderList";
import {
  StatusBadge,
  StatusTimeline,
} from "@/components/orders/StatusTimeline";
import { rupees } from "@/components/restaurants/catalogFormat";
import "@/styles/orders.css";

export function OrderDetail() {
  const top = useRef<HTMLElement>(null);
  const id = useParams().orderId?.toLowerCase() ?? "";
  const generation = useAuth((s) => s.generation);
  const location = useLocation();
  useLayoutEffect(() => {
    top.current?.scrollIntoView?.({ block: "start" });
  }, [location.key]);
  return (
    <section ref={top} className="orders-view">
      <Link className="food-link min-h-11" to="/orders">
        <ArrowLeft size={16} />
        All orders
      </Link>
      <h1>Order details</h1>
      <Details key={generation + location.key + id} id={id} />
    </section>
  );
}
function Details({ id }: { id: string }) {
  const { data, status, next } = useCatalog(async (signal) =>
    getOrder(id, signal),
  );
  if (status === "error")
    return (
      <div role="alert" className="feedback tone-error">
        Order unavailable. Check the reference or try again.
        <button onClick={next} className="food-link">
          Try again
        </button>
      </div>
    );
  if (!data) return <OrderLoading />;
  return (
    <>
      <div className="order-box mb-4">
        <RestaurantName id={data.restaurant_id} />
        <time
          className="block mt-2 text-secondary tabular-nums"
          dateTime={data.created_at}
        >
          {when(data.created_at)}
        </time>
        <p className="order-reference">Order {data.id}</p>
      </div>
      <div className="order-columns">
        <Tracking order={data} />
        <div className="grid min-w-0 content-start gap-4">
          <div className="order-box">
            <h2>Ordered items</h2>
            <ul className="divide-y divide-border tabular-nums">
              {data.items.map((i) => (
                <li key={i.id} className="py-3">
                  <div className="order-row">
                    <strong>{i.dish_name}</strong>
                    <span>{rupees(i.subtotal)}</span>
                  </div>
                  <p className="text-secondary">
                    {i.quantity} × {rupees(i.unit_price)}
                  </p>
                </li>
              ))}
            </ul>
            <div className="order-row pt-3 border-t border-border font-bold text-section tabular-nums">
              <span>Order total</span>
              {rupees(data.total_amount)}
            </div>
          </div>
          <div className="order-box">
            <h2 className="flex gap-2 items-center">
              <MapPin size={18} aria-hidden />
              Delivery address
            </h2>
            <p className="mt-2 text-base whitespace-pre-line">
              {data.delivery_address} · {data.delivery_city}
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
function Tracking({ order }: { order: OrderDetails }) {
  const { data, updated, loading, error, refresh } = useOrderStatus(
    order.id,
    order.status,
  );
  const status = data?.status ?? order.status;
  const eta = data?.eta_minutes ?? order.eta_minutes;
  return (
    <div className="order-box">
      <div className="order-row mb-2">
        <h2>Simulated delivery</h2>
        <button
          className="icon-action"
          aria-label="Refresh tracking"
          disabled={loading}
          onClick={refresh}
        >
          <RefreshCw
            aria-hidden
            className={loading ? "spinner" : undefined}
            size={16}
          />
        </button>
      </div>
      <div role="status" className="tracking-summary">
        <StatusBadge status={status} />
        {!orderLabels[status].terminal && (
          <p className="mt-2">
            {eta && eta > 0
              ? "Estimated duration · " + eta + " min"
              : "Estimate unavailable"}
          </p>
        )}
        <p className="text-xs text-secondary mt-2">
          {updated
            ? "Updated " + when(updated)
            : loading
              ? "Loading tracking…"
              : ""}
        </p>
      </div>
      {error && (
        <p role="alert" className="feedback tone-warning mt-2">
          {error}
        </p>
      )}
      {data && <StatusTimeline tracking={data} />}
    </div>
  );
}
