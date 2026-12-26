import { create } from "zustand";
import { ApiError } from "@/api/http";
import * as api from "@/api/checkout";
import {
  matchesCart,
  receipt,
  type Receipt,
  type Preview,
  type Prepared,
  type Confirmation,
  type Order,
} from "@/types/checkout";
import type { GenieEvent } from "@/types/events";
import { useCart, blocked } from "./cart";
import { useAuth, onAccountReset } from "./auth";

type Phase =
  | "idle"
  | "loading"
  | "review"
  | "confirming"
  | "confirmed"
  | "placing"
  | "success"
  | "expired"
  | "invalidated"
  | "failed"
  | "unknown"
  | "checking";
type Remedy = "profile" | "cart" | "browse" | "signin";
const validation = new Map<string, [string, Remedy?]>([
  [
    "Complete your delivery profile first",
    ["Complete your delivery profile before checkout.", "profile"],
  ],
  [
    "Delivery profile is missing",
    ["Complete your delivery profile before checkout.", "profile"],
  ],
  [
    "Unsupported delivery city",
    ["Select a supported delivery city.", "profile"],
  ],
  [
    "Restaurant is outside your delivery city",
    ["This restaurant does not serve your selected delivery city.", "profile"],
  ],
  [
    "Dish violates recorded diet",
    [
      "An item conflicts with your dietary preference. Remove it or review your profile.",
      "profile",
    ],
  ],
  [
    "Dish contains recorded allergens",
    [
      "An item contains a restricted allergen. Remove it before checkout.",
      "cart",
    ],
  ],
  [
    "Dish allergen information is unavailable",
    [
      "Allergen information is unavailable. Remove the affected item before checkout.",
      "cart",
    ],
  ],
  [
    "Explicit user confirmation is required",
    ["Review and approve the order before placing it."],
  ],
  [
    "Approved amount does not match order total",
    ["The approved amount differs from the total. Review checkout again."],
  ],
  ["Order amount is not authorized", ["Review and approve the current total."]],
  [
    "Additional confirmation required for high-value order",
    ["This total requires a second approval. Review checkout again."],
  ],
  [
    "Additional confirmation is required",
    ["This total requires a second approval. Review checkout again."],
  ],
  ["Confirmation not found", ["Approval not found. Review checkout again."]],
  [
    "Confirmation is no longer valid",
    ["Approval is no longer valid. Review checkout again."],
  ],
  [
    "Confirmation belongs to another cart",
    ["Approval does not match this cart. Review checkout again."],
  ],
  ["Cart is empty", ["Add items before checking out.", "browse"]],
  [
    "Restaurant is currently unavailable",
    ["Review unavailable items in your cart.", "cart"],
  ],
  ["Dish not found", ["Review unavailable items in your cart.", "cart"]],
  [
    "Cart has changed. Review checkout again",
    ["Your cart has changed. Review the updated checkout."],
  ],
  [
    "Cart has changed since confirmation",
    ["Your cart has changed. Review the updated checkout."],
  ],
  [
    "Checkout details have changed",
    ["Checkout details changed. Review and approve again."],
  ],
  [
    "Order details have changed",
    ["Order details changed. Review and approve again."],
  ],
  [
    "Confirmation has expired",
    ["Confirmation expired. Refresh checkout to approve again."],
  ],
]);
export function checkoutFailure(cause: unknown) {
  if (cause instanceof ApiError) {
    if (cause.kind === "cancelled" && cause.detail === "timeout")
      return {
        error:
          "Checkout timed out. Refresh checkout to review the current cart.",
      };
    if (cause.kind === "invalid-response")
      return {
        error:
          "The checkout response could not be verified. Refresh checkout before approving.",
      };
    if (cause.status === 403)
      return { error: "Your session does not have permission to check out." };
    if (cause.status === 429)
      return { error: "Too many requests. Wait before refreshing checkout." };
    if (cause.status && cause.status >= 500)
      return {
        error:
          "The checkout service could not complete the request. Try again later.",
      };
    if (cause.kind === "network")
      return { error: "Unable to connect. Please try again." };
    if (cause.status === 401)
      return { error: "Sign in again to continue.", remedy: "signin" as const };
    const d = cause.detail;
    const reason = d && typeof d === "object" && "message" in d ? d.message : d;
    if (
      typeof reason === "string" &&
      [400, 404, 409, 422].includes(cause.status ?? 0)
    ) {
      const known = validation.get(reason);
      if (known) return { error: known[0], remedy: known[1] };
    }
  }
  return {
    error:
      "Checkout unavailable. Check the cart and delivery profile before trying again.",
  };
}
type State = {
  remedy?: Remedy;
  phase: Phase;
  open: boolean;
  preview?: Preview;
  order?: Receipt;
  error?: string;
  missing: boolean;
  consent: boolean;
  extra: boolean;
  expires?: number;
  genie: boolean;
};
type Actions = {
  start: (hint?: Prepared) => Promise<void>;
  close: () => void;
  approve: (value: boolean, extra?: boolean) => void;
  submit: () => Promise<void>;
  check: () => Promise<void>;
  reviewOriginal: () => Promise<void>;
  invalidate: () => void;
  event: (e: GenieEvent) => void;
  reset: () => void;
};
const initial: State = {
  phase: "idle",
  open: false,
  preview: undefined,
  order: undefined,
  error: undefined,
  remedy: undefined,
  missing: false,
  consent: false,
  extra: false,
  expires: undefined,
  genie: false,
};
export const critical = (phase: Phase) =>
  ["confirming", "confirmed", "placing"].includes(phase);
export function canReview() {
  const cart = useCart.getState();
  const auth = useAuth.getState();
  return (
    !!cart.cart?.items.length &&
    !blocked(cart) &&
    auth.profile?.delivery_city_supported !== false &&
    !!auth.session?.mcp &&
    !["saving", "loading"].includes(auth.profileState)
  );
}
export const useCheckout = create<State & Actions>((set, get) => {
  let request: AbortController | undefined;
  let hint: Prepared | undefined;
  let reusable = false;
  let pending:
    { approval: Confirmation; preview: Preview; owner: string } | undefined;
  function next() {
    request?.abort();
    request = new AbortController();
    return request.signal;
  }
  function lock(checkout: boolean) {
    useCart.setState({ checkout });
  }
  function invalidate() {
    hint = undefined;
    reusable = false;
    if (pending) {
      if (
        ["review", "loading", "confirming", "confirmed"].includes(get().phase)
      ) {
        lock(false);
        request?.abort();
        set({ ...initial, open: true, phase: "unknown" });
      } else if (get().phase === "unknown") set({ expires: undefined });
      return;
    }
    if (!["loading", "review", "confirming", "confirmed"].includes(get().phase))
      return;
    request?.abort();
    lock(false);
    set({
      ...initial,
      phase: "invalidated",
      open: true,
      error:
        "Your cart or delivery details may have changed. Refresh checkout and review again.",
    });
  }
  function success(order: Order) {
    if (!pending) return;
    const result = receipt(
      order,
      pending.owner,
      pending.approval,
      pending.preview,
    );
    pending = undefined;
    set({ ...initial, phase: "success", open: true, order: result });
    lock(false);
    void useCart.getState().refresh();
  }
  async function check() {
    if (!pending || get().phase !== "unknown") return;
    const signal = next();
    set({ phase: "checking", open: true });
    try {
      const order = await api.findOrder(
        pending.preview,
        pending.approval.confirmation_id,
        signal,
      );
      if (!signal.aborted && order) success(order);
    } catch {
      /* A failed read cannot establish whether the write committed. */
    } finally {
      if (!signal.aborted && get().phase === "checking")
        set({
          phase: "unknown",
          expires:
            reusable && pending
              ? Date.parse(pending.approval.expires_at)
              : undefined,
        });
    }
  }
  return {
    ...initial,
    check,
    async reviewOriginal() {
      if (!pending || get().phase !== "unknown" || !canReview() || !reusable)
        return;
      const expires = Date.parse(pending.approval.expires_at);
      if (expires <= Date.now()) return;
      const signal = next();
      set({ phase: "loading" });
      try {
        const preview = await api.getCheckoutPreview(signal);
        if (signal.aborted) return;
        if (
          expires <= Date.now() ||
          !matchesCart(preview, useCart.getState().cart) ||
          preview.snapshot_hash !== pending.preview.snapshot_hash ||
          preview.total_amount !== pending.preview.total_amount ||
          preview.requires_extra_confirmation !==
            pending.preview.requires_extra_confirmation ||
          preview.delivery_address !== pending.preview.delivery_address
        ) {
          invalidate();
          return;
        }
        set({ ...initial, open: true, phase: "review", preview, expires });
      } catch {
        if (!signal.aborted) invalidate();
      }
    },
    invalidate,
    reset() {
      request?.abort();
      pending = undefined;
      reusable = false;
      hint = undefined;
      lock(false);
      set(initial);
    },
    close() {
      if (critical(get().phase)) return;
      if (get().phase === "success") {
        set({ open: false });
        return;
      }
      if (pending) {
        if (get().phase === "review" || get().phase === "loading") {
          request?.abort();
          set({ ...initial, phase: "unknown", expires: get().expires });
        } else set({ open: false });
        return;
      }
      request?.abort();
      set(initial);
    },
    async start(prepared) {
      if (pending) {
        set({ open: true });
        return;
      }
      if (critical(get().phase) || get().phase === "loading" || !canReview())
        return;
      const signal = next();
      set({ ...initial, phase: "loading", open: true, genie: !!prepared });
      try {
        const p = await api.getCheckoutPreview(signal);
        if (signal.aborted) return;
        const profile = useAuth.getState().profile;
        if (
          !matchesCart(p, useCart.getState().cart) ||
          !profile?.address.trim() ||
          p.delivery_address !== profile.address ||
          (prepared &&
            (p.snapshot_hash !== prepared.snapshot_hash ||
              p.total_amount !== prepared.total_amount ||
              p.requires_extra_confirmation !==
                prepared.requires_extra_confirmation ||
              p.delivery_address !== prepared.delivery_address))
        ) {
          invalidate();
          void useCart.getState().refresh();
          void useAuth.getState().loadProfile();
          return;
        }
        set({ phase: "review", preview: p });
      } catch (error) {
        if (signal.aborted) return;
        const missing =
          error instanceof ApiError &&
          error.status === 409 &&
          error.detail === "Complete your delivery profile first";
        set({
          phase: "failed",
          missing,
          ...checkoutFailure(error),
        });
        if (!missing) void useCart.getState().refresh();
      }
    },
    approve(value, extra = false) {
      if (get().phase !== "review") return;
      if (extra) set({ extra: value });
      else set({ consent: value });
    },
    async submit() {
      const { phase, preview: p, consent, extra } = get();
      const auth = useAuth.getState();
      if (
        phase !== "review" ||
        !p ||
        !consent ||
        (p.requires_extra_confirmation && !extra) ||
        !canReview() ||
        !auth.session
      )
        return;
      const owner = auth.session.user.id;
      const version = useCart.getState().reviewGeneration;
      const signal = next();
      const valid = () =>
        auth.generation === useAuth.getState().generation &&
        !!useAuth.getState().session?.mcp &&
        version === useCart.getState().reviewGeneration &&
        matchesCart(p, useCart.getState().cart) &&
        useAuth.getState().profile?.address === p.delivery_address;
      if (!valid()) return invalidate();
      const recovery = !!pending;
      lock(true);
      set({ phase: "confirming" });
      try {
        // Explicit recovery reuses the exact original approval and never confirms twice.
        const approval = pending
          ? pending.approval
          : await api.confirmCheckout(p, extra, signal);
        if (signal.aborted) return;
        const expires = Date.parse(approval.expires_at);
        set({ phase: "confirmed", expires });
        if (signal.aborted) return;
        if (!valid()) return invalidate();
        if (expires <= Date.now()) {
          lock(false);
          if (pending) {
            reusable = false;
            set({ ...initial, phase: "unknown", open: true });
            return;
          }
          set({
            ...initial,
            open: true,
            phase: "expired",
            error:
              "Confirmation expired. Refresh checkout to approve a new review.",
          });
          return;
        }
        if (!pending) reusable = true;
        pending = { approval, preview: p, owner };
        set({ phase: "placing", consent: false, extra: false });
        const order = await api.placeOrder(approval.confirmation_id, signal);
        if (!signal.aborted) success(order);
      } catch (error) {
        if (signal.aborted) return;
        lock(false);
        const status = error instanceof ApiError ? error.status : undefined;
        if (
          pending &&
          (recovery || !status || ![400, 403, 404, 409, 422].includes(status))
        ) {
          if (recovery) reusable = false;
          set({ ...initial, phase: "unknown", open: true });
          void useCart.getState().refresh();
          await check();
          return;
        }
        pending = undefined;
        const expired =
          error instanceof ApiError &&
          error.detail === "Confirmation has expired";
        set({
          ...initial,
          open: true,
          phase: expired
            ? "expired"
            : status === 409
              ? "invalidated"
              : "failed",
          ...checkoutFailure(error),
        });
        void useCart.getState().refresh();
      }
    },
    event(e) {
      if (e.type === "checkout.error" || e.type === "checkout.invalidated") {
        invalidate();
        return;
      }
      if (get().phase !== "idle" && !(get().phase === "success" && !get().open))
        return;
      if (e.type === "checkout.prepared")
        hint = matchesCart(e.data, useCart.getState().cart)
          ? e.data
          : undefined;
      if (e.type === "agent.completed" && hint) {
        const prepared = hint;
        hint = undefined;
        if (
          e.data.status === "completed" &&
          matchesCart(prepared, useCart.getState().cart)
        )
          void get().start(prepared);
      }
    },
  };
});
onAccountReset(() => useCheckout.getState().reset());
useCart.subscribe((s, prev) => {
  if (s.reviewGeneration !== prev.reviewGeneration || (!prev.genie && s.genie))
    useCheckout.getState().invalidate();
});
useAuth.subscribe((s, prev) => {
  if (
    s.profile !== prev.profile ||
    s.profileState === "saving" ||
    (!s.session?.mcp && prev.session?.mcp)
  )
    useCheckout.getState().invalidate();
});
