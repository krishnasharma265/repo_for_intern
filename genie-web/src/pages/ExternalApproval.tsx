import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { getCart } from "@/api/cart";
import { confirmCheckout, getCheckoutPreview } from "@/api/checkout";
import { ReviewDetails } from "@/components/checkout/CheckoutDialog";
import { useAuth } from "@/stores/auth";
import { checkoutFailure } from "@/stores/checkout";
import { matchesCart, type Preview, type Confirmation } from "@/types/checkout";

export function ExternalApproval() {
  const { snapshot = "", pending } = useParams();
  const owner = useAuth((s) => s.session?.user.id);
  return owner ? (
    <Approval
      key={owner + snapshot + pending}
      pending={pending}
      owner={owner}
      snapshot={snapshot}
    />
  ) : null;
}

function Approval({
  owner,
  snapshot,
  pending,
}: {
  owner: string;
  snapshot: string;
  pending?: string;
}) {
  const [review, setReview] = useState<{
    preview: Preview;
    restaurant: string;
    city: string;
  }>();
  const [error, setError] = useState("");
  const [consent, setConsent] = useState(false);
  const [extra, setExtra] = useState(false);
  const [busy, setBusy] = useState(false);
  const [approval, setApproval] = useState<Confirmation>();
  const [copy, setCopy] = useState("");
  const sent = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      if (
        !/^[a-f0-9]{64}$/.test(snapshot) ||
        (pending &&
          !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(pending))
      )
        return setError("Invalid approval link.");
      try {
        const preview = await getCheckoutPreview(signal);
        if (signal.aborted) return;
        if (preview.snapshot_hash !== snapshot)
          return setError(
            "This preview is out of date or belongs to another account.",
          );
        const cart = await getCart(signal);
        if (signal.aborted) return;
        if (
          cart.user_id !== owner ||
          !matchesCart(preview, cart) ||
          !cart.restaurant_name ||
          !cart.restaurant_city ||
          preview.budget_exceeded !== cart.budget_exceeded ||
          cart.items.some((i) => i.conflicts?.length)
        ) {
          return setError("Your cart or delivery details changed.");
        }
        setReview({
          preview,
          restaurant: cart.restaurant_name,
          city: cart.restaurant_city,
        });
      } catch (e) {
        if (!signal.aborted) setError(checkoutFailure(e).error);
      }
    }
    void load();
    return () => controller.abort();
  }, [owner, snapshot, pending]);

  useEffect(() => {
    if (!approval) return;
    const timer = window.setTimeout(
      () => {
        setApproval(undefined);
        setError("The confirmation has expired.");
      },
      Math.max(0, Date.parse(approval.expires_at) - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [approval]);

  const ready =
    review && consent && (!review.preview.requires_extra_confirmation || extra);
  async function confirm() {
    if (
      !review ||
      !ready ||
      sent.current ||
      useAuth.getState().session?.user.id !== owner
    )
      return;
    sent.current = true;
    setBusy(true);
    try {
      const result = await confirmCheckout(
        review.preview,
        extra,
        undefined,
        pending,
      );
      if (Date.parse(result.expires_at) <= Date.now())
        setError("The confirmation has expired.");
      else setApproval(result);
    } catch (e) {
      setError(checkoutFailure(e).error);
    } finally {
      setBusy(false);
      setReview(undefined);
    }
  }
  async function copyId() {
    if (!approval) return;
    try {
      await navigator.clipboard.writeText(approval.confirmation_id);
      setCopy("Copied.");
    } catch {
      setCopy("Select and copy the ID manually.");
    }
  }
  return (
    <main className="mx-auto max-w-xl p-4 sm:py-10">
      <Link className="brand" to="/">
        <img src="/twiggy.svg" alt="" width="36" height="36" />
        Twiggy
      </Link>
      <section className="surface-card mt-5 p-5">
        <h1 className="text-2xl font-bold mb-4">
          {approval ? "Order approved" : "Review checkout"}
        </h1>
        {error ? (
          <div role="alert">
            <p className="text-error">{error}</p>
            <p className="my-3">
              Check your account and request a fresh preview from your
              assistant.
            </p>
            <button
              className="outline-action"
              onClick={() => useAuth.getState().logout()}
            >
              Sign out
            </button>
          </div>
        ) : approval ? (
          <div className="space-y-4">
            <p>
              {pending
                ? "No order has been placed yet. Your assistant can now place this order once."
                : "No order has been placed yet. Give this confirmation ID only to the assistant you want to place this order."}
            </p>
            <code className="block break-all select-all rounded-lg bg-primary-soft p-3">
              {approval.confirmation_id}
            </code>
            <button className="primary-action" onClick={copyId}>
              Copy confirmation ID
            </button>
            <span role="status">{copy}</span>
            <p>
              Valid until {new Date(approval.expires_at).toLocaleString()}{" "}
              unless your order details change.
            </p>
          </div>
        ) : review ? (
          <>
            <ReviewDetails
              p={review.preview}
              restaurant={review.restaurant}
              city={review.city}
              consent={consent}
              extra={extra}
              disabled={busy}
              approve={(v, second) => (second ? setExtra(v) : setConsent(v))}
            />
            <p className="my-4 text-sm">
              {pending
                ? "Confirming authorizes the assistant that requested this review to place this order once."
                : "Confirming generates a single-use ID. Your assistant still needs that ID to place the order."}
            </p>
            <button
              className="primary-action w-full"
              disabled={!ready || busy}
              onClick={confirm}
            >
              {busy ? "Confirming…" : "Confirm Order"}
            </button>
          </>
        ) : (
          <p role="status">Checking your order…</p>
        )}
      </section>
    </main>
  );
}
