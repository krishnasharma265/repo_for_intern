import { useState } from "react";
import { Link, useLocation } from "react-router";
import { RefreshCw, ReceiptText } from "lucide-react";
import { listOrders } from "@/api/orders";
import { useCatalog } from "@/hooks/useCatalog";
import { useAuth } from "@/stores/auth";
import { useCheckout } from "@/stores/checkout";
import { OrderList, OrderLoading } from "@/components/orders/OrderList";
import { when } from "@/config/orderStatus";
import type { OrderPage } from "@/types/orders";
import "@/styles/orders.css";

export function Orders() {
  const generation = useAuth((s) => s.generation);
  const location = useLocation();
  const [revision, setRevision] = useState(0);
  return (
    <History
      key={generation + location.key + revision}
      refresh={() => setRevision((v) => v + 1)}
    />
  );
}
function History({ refresh }: { refresh: () => void }) {
  const checkout = useCheckout();
  const { data, status, next } = useCatalog<OrderPage & { updated: number }>(
    async (signal, last) => {
      const page = await listOrders(
        20,
        last ? last.offset + last.limit : 0,
        signal,
      );
      const orders = new Map(last?.orders.map((o) => [o.id, o]));
      for (const order of page.orders) orders.set(order.id, order);
      return { ...page, orders: [...orders.values()], updated: Date.now() };
    },
  );

  return (
    <section className="orders-view">
      <div className="order-row">
        <h1>Orders</h1>
        <button
          className="ghost-action px-2 text-sm"
          disabled={status === "loading"}
          onClick={refresh}
        >
          <RefreshCw
            size={16}
            aria-hidden
            className={status === "loading" ? "spinner" : undefined}
          />
          Refresh orders
        </button>
      </div>
      {["unknown", "checking"].includes(checkout.phase) && (
        <div className="feedback tone-warning mb-4">
          Your last checkout is unresolved. Similar orders do not confirm the
          outcome. Reloading, signing out or session expiry clears recovery
          information.
          <button className="food-link" onClick={() => void checkout.start()}>
            Review unresolved checkout
          </button>
        </div>
      )}

      {data && data.total > 0 && (
        <p className="text-sm mb-4 text-secondary">
          {data.orders.length} of {data.total} orders · Updated{" "}
          {when(data.updated)}
        </p>
      )}
      {data &&
        (data.orders.length ? (
          <OrderList orders={data.orders} />
        ) : (
          <div className="order-box empty-state py-8">
            <ReceiptText
              className="mx-auto my-5 size-icon-empty text-primary-edge"
              aria-hidden
            />
            <h2>No orders yet</h2>
            <p className="mt-2 mb-5">
              Your simulated orders will appear here after checkout.
            </p>
            <Link className="primary-action" to="/" state={{ browse: true }}>
              Browse food
            </Link>
          </div>
        ))}
      {status === "loading" && <OrderLoading />}
      {status === "error" && (
        <div role="alert" className="feedback tone-error">
          Couldn’t load orders.
          <button className="food-link" onClick={next}>
            Try again
          </button>
        </div>
      )}
      {status === "ready" && data && data.offset + data.limit < data.total && (
        <button onClick={next} className="outline-action flex mx-auto mt-4">
          Load more orders
        </button>
      )}
    </section>
  );
}
