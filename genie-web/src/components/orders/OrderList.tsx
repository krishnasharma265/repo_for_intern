import { useState } from "react";
import { Link } from "react-router";
import { Store, ArrowRight, LoaderCircle } from "lucide-react";
import { useCatalog } from "@/hooks/useCatalog";
import { getRestaurant } from "@/api/catalog";
import { orderLabels, when } from "@/config/orderStatus";
import { rupees } from "@/components/restaurants/catalogFormat";
import type { Summary } from "@/types/orders";
import { StatusBadge } from "./StatusTimeline";

type Names = Map<string, ReturnType<typeof getRestaurant>>;
export function RestaurantName({ id, cache }: { id: string; cache?: Names }) {
  const { data } = useCatalog((signal) => {
    const existing = cache?.get(id);
    if (existing) return existing;
    const read = getRestaurant(id, signal);
    cache?.set(id, read);
    return read;
  });
  return <StoreName name={data?.name ?? "Restaurant unavailable"} />;
}
function StoreName({ name }: { name: string }) {
  return (
    <span className="inline-flex min-w-0 gap-2 font-bold text-section items-center">
      <Store className="shrink-0 text-primary-edge" size={18} aria-hidden />
      {name}
    </span>
  );
}
export function OrderList({ orders }: { orders: Summary[] }) {
  // Appended pages retain the original cards and their abortable reads.
  const [names] = useState<Names>(() => new Map());
  return (
    <ul className="grid gap-4">
      {orders.map((o) => (
        <li className="order-box order-summary" key={o.id}>
          <div className="order-row">
            {o.restaurant_name ? (
              <StoreName name={o.restaurant_name} />
            ) : (
              <RestaurantName
                key={o.restaurant_id}
                id={o.restaurant_id}
                cache={names}
              />
            )}
            <StatusBadge status={o.status} />
          </div>
          <p className="mt-2 text-secondary tabular-nums">
            <time dateTime={o.created_at}>{when(o.created_at)}</time>
          </p>
          <p className="order-reference">Order {o.id}</p>
          <div className="order-row border-t border-border mt-3 pt-2">
            <strong className="text-section tabular-nums">
              {rupees(o.total_amount)}
            </strong>
            <Link
              className={
                orderLabels[o.status].terminal
                  ? "ghost-action"
                  : "outline-action"
              }
              to={"/orders/" + o.id}
            >
              {orderLabels[o.status].terminal ? "View details" : "Track order"}
              <ArrowRight size={16} />
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}
export function OrderLoading() {
  return (
    <div role="status">
      <p className="loading-inline">
        <LoaderCircle aria-hidden className="spinner" />
        Loading order information…
      </p>
      <div aria-hidden className="h-28 skeleton mt-4" />
      <div aria-hidden className="h-28 skeleton mt-4" />
    </div>
  );
}
