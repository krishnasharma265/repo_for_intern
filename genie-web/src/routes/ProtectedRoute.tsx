import { useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "@/stores/auth";

import { destination } from "./destination";

export function ProtectedRoute() {
  const session = useAuth((s) => s.session);
  // Explicit sign-out must not carry a previous account’s destination forward.
  const [enteredSignedIn] = useState(Boolean(session));
  const expired = useAuth((s) => s.error?.kind === "expired");
  const preserve = !enteredSignedIn || expired;
  const { pathname } = useLocation();
  return session ? (
    <Outlet />
  ) : (
    <Navigate
      to="/login"
      replace
      state={{ from: preserve ? destination(pathname) : "/" }}
    />
  );
}
