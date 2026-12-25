import { useEffect } from "react";
import { useCart } from "@/stores/cart";
import { useAuth } from "@/stores/auth";
export function useCartSync() {
  const account = useAuth((s) => s.session?.user.id);
  const saved = useAuth((s) => s.profileState === "saved");
  useEffect(() => {
    if (!account) return;
    const refresh = () => void useCart.getState().refresh();
    if (saved || useCart.getState().sync === "idle") refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [account, saved]);
}
