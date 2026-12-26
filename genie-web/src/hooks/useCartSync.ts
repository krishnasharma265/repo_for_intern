import { useLocation, useNavigate } from "react-router";
import { useCheckout } from "@/stores/checkout";
import { useEffect } from "react";
import { useCart } from "@/stores/cart";
import { useAuth } from "@/stores/auth";
export function useCartSync() {
  const account = useAuth((s) => s.session?.user.id);
  const location = useLocation();
  const navigate = useNavigate();
  const saved = useAuth((s) => s.profileState === "saved");
  const sync = useCart((s) => s.sync);
  useEffect(() => {
    if (
      saved &&
      location.pathname === "/profile" &&
      location.state?.checkout === true &&
      sync === "ready"
    ) {
      navigate("/profile", { replace: true, state: null });
      void useCheckout.getState().start();
    }
  }, [location, navigate, saved, sync]);
  useEffect(() => {
    if (!account) return;
    const refresh = () => void useCart.getState().refresh();
    if (saved || useCart.getState().sync === "idle") refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [account, saved]);
}
