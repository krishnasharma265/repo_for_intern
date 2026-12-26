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
      <div role="alert" className="order-box">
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
        <p className="mt-2">{when(data.created_at)}</p>
        <p className="text-zinc-600 text-xs mt-1">Order {data.id}</p>
      </div>
      <div className="order-columns">
        <Tracking order={data} />
        <div className="grid content-start gap-4">
          <div className="order-box">
            <h2>Ordered items</h2>
            <ul className="divide-y divide-border">
              {data.items.map((i) => (
                <li key={i.id} className="py-3">
                  <div className="order-row">
                    <strong>{i.dish_name}</strong>
                    <span>{rupees(i.subtotal)}</span>
                  </div>
                  <p className="text-zinc-600">
                    {i.quantity} × {rupees(i.unit_price)}
                  </p>
                </li>
              ))}
            </ul>
            <div className="order-row pt-3 border-t border-border font-bold text-base">
              <span>Order total</span>
              {rupees(data.total_amount)}
            </div>
          </div>
          <div className="order-box">
            <h2 className="flex gap-2 items-center">
              <MapPin size={18} aria-hidden />
              Delivery address
            </h2>
            <p className="mt-2">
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
      <div className="order-row mb-3">
        <h2>Simulated delivery</h2>
        <button
          className="icon-action"
          aria-label="Refresh tracking"
          disabled={loading}
          onClick={refresh}
        >
          <RefreshCw size={16} />
        </button>
      </div>
      <div role="status">
        <StatusBadge status={status} />
        {!orderLabels[status].terminal && (
          <p className="mt-2">
            {eta && eta > 0
              ? "Estimated duration · " + eta + " min"
              : "Estimate unavailable"}
          </p>
        )}
        <p className="text-xs text-zinc-600 mt-2">
          {updated
            ? "Updated " + when(updated)
            : loading
              ? "Loading tracking…"
              : ""}
        </p>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-primary-edge">
          {error}
        </p>
      )}
      {data && <StatusTimeline tracking={data} />}
    </div>
  );
}
