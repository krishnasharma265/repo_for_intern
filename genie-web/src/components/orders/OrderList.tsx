import { useState } from "react";
import { Link } from "react-router";
import { Store, ArrowRight } from "lucide-react";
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
  return (
    <span className="inline-flex gap-2 font-bold text-base items-center">
      <Store className="shrink-0 text-primary-edge" size={18} aria-hidden />
      {data?.name ?? "Restaurant " + id}
    </span>
  );
}
export function OrderList({ orders }: { orders: Summary[] }) {
  // Appended pages retain the original cards and their abortable reads.
  const [names] = useState<Names>(() => new Map());
  return (
    <ul className="grid gap-4">
      {orders.map((o) => (
        <li className="order-box" key={o.id}>
          <div className="order-row">
            <RestaurantName
              key={o.restaurant_id}
              id={o.restaurant_id}
              cache={names}
            />
            <StatusBadge status={o.status} />
          </div>
          <p className="mt-3">
            <time dateTime={o.created_at}>{when(o.created_at)}</time>
          </p>
          <p className="text-zinc-600 mt-1 text-xs">Order {o.id}</p>
          <div className="order-row border-t border-border mt-3 pt-2">
            <strong className="text-lg">{rupees(o.total_amount)}</strong>
            <Link className="food-link min-h-11" to={"/orders/" + o.id}>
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
      <p>Loading order information…</p>
      <div aria-hidden className="h-28 bg-zinc-100 rounded-card mt-4" />
      <div aria-hidden className="h-28 bg-zinc-100 rounded-card mt-4" />
    </div>
  );
}
