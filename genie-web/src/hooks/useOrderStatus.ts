import { useEffect, useRef, useState } from "react";
import { getOrderStatus } from "@/api/orders";
import { ApiError } from "@/api/http";
import { orderLabels, stages } from "@/config/orderStatus";
import { onAccountReset } from "@/stores/auth";
import type { Status, Tracking } from "@/types/orders";
type State = {
  data?: Tracking;
  updated?: number;
  loading: boolean;
  error?: string;
};
export function useOrderStatus(id: string, initial: Status, interval = 5000) {
  const [state, set] = useState<State>({ loading: true });
  const trigger = useRef<() => void>(() => {});
  useEffect(() => {
    let stopped = false,
      failures = 0,
      current = initial,
      loaded = false,
      blocked = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active: AbortController | undefined;
    function pause() {
      clearTimeout(timer);
      active?.abort();
      active = undefined;
    }
    async function read() {
      if (active || stopped || document.hidden) return;
      clearTimeout(timer);
      const request = new AbortController();
      active = request;
      set((s) => ({ ...s, loading: true }));
      let retry = true;
      try {
        const data = await getOrderStatus(id, request.signal);
        if (request.signal.aborted) return;
        if (
          (orderLabels[current].terminal && current !== data.status) ||
          (data.status !== "CANCELLED" &&
            stages.indexOf(data.status) < stages.indexOf(current))
        )
          throw new ApiError("invalid-response");
        blocked = false;
        current = data.status;
        loaded = true;
        failures = 0;
        set({ data, loading: false, updated: Date.now() });
      } catch (error) {
        if (request.signal.aborted) return;
        failures = Math.min(3, failures + 1);
        const unavailable =
          error instanceof ApiError &&
          [401, 403, 404].includes(error.status ?? 0);
        blocked =
          unavailable ||
          (error instanceof ApiError && error.kind === "invalid-response");
        retry = !blocked;
        set((s) => ({
          ...s,
          loading: false,
          error: unavailable
            ? "Order unavailable."
            : "Tracking update unavailable. Showing the last known status.",
        }));
      } finally {
        if (active === request) {
          active = undefined;
          if (
            retry &&
            !orderLabels[current].terminal &&
            !stopped &&
            !document.hidden
          )
            timer = setTimeout(read, interval * Math.min(6, 2 ** failures));
        }
      }
    }
    function visibility() {
      if (document.hidden) {
        pause();
        set((s) => ({ ...s, loading: false }));
      } else if (!blocked && (!loaded || !orderLabels[current].terminal))
        void read();
    }
    function stop() {
      stopped = true;
      pause();
      document.removeEventListener("visibilitychange", visibility);
    }
    trigger.current = () => void read();
    const unsubscribe = onAccountReset(stop);
    document.addEventListener("visibilitychange", visibility);
    queueMicrotask(() => void read());
    return () => {
      unsubscribe();
      stop();
    };
  }, [id, initial, interval]);
  return { ...state, refresh: () => trigger.current() };
}
