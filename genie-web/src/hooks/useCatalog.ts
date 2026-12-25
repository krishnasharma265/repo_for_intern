import { useEffect, useRef, useState } from "react";

// Each keyed view owns one query. Changing the key discards its entire request chain.
export function useCatalog<T>(
  load: (signal: AbortSignal, previous?: T) => Promise<T>,
) {
  const [request] = useState(() => load);
  const [data, setData] = useState<T>();
  const [status, setStatus] = useState<"loading" | "error" | "ready">(
    "loading",
  );
  const [attempt, setAttempt] = useState(0);
  const last = useRef<T | undefined>(undefined);
  useEffect(() => {
    const active = new AbortController();
    const { signal } = active;
    async function run() {
      if (signal.aborted) return;
      try {
        const result = await request(signal, last.current);
        if (signal.aborted) return;
        last.current = result;
        setData(result);
        setStatus("ready");
      } catch {
        if (!signal.aborted) setStatus("error");
      }
    }
    queueMicrotask(() => void run());
    return () => active.abort();
  }, [request, attempt]);
  function next() {
    if (status === "loading") return;
    setStatus("loading");
    setAttempt((n) => n + 1);
  }
  return { data, status, next };
}
