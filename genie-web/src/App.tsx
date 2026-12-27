import { ExternalApproval } from "@/pages/ExternalApproval";
import { Orders } from "@/pages/Orders";
import { OrderDetail } from "@/pages/OrderDetail";
import { useChat } from "@/stores/chat";
import { AppShell } from "@/components/layout/AppShell";
import { Chat } from "@/pages/Chat";
import { useEffect, useLayoutEffect } from "react";
import { ArrowLeft } from "lucide-react";
import {
  Link,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useParams,
  useNavigate,
} from "react-router";
import { AccountForm } from "@/pages/AccountForm";
import { Profile } from "@/pages/Profile";
import { useAuth } from "@/stores/auth";
import { destination } from "./routes/destination";
import { ProtectedRoute } from "@/routes/ProtectedRoute";

function Notice({ title }: { title: string }) {
  return (
    <section className="text-center">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      <p className="mt-3 mb-6 text-secondary">We couldn’t find that page.</p>
      <Link className="primary-action" to="/">
        <ArrowLeft size={18} aria-hidden />
        Back to Genie
      </Link>
    </section>
  );
}

function Home() {
  const id = useParams().conversationId?.toLowerCase();
  const sessionId = useChat((s) => s.sessionId);
  const status = useChat((s) => s.historyStatus);
  const open = useChat((s) => s.open);
  const connected = useAuth((s) => !!s.session?.mcp);
  const navigate = useNavigate();
  useLayoutEffect(() => {
    void open(id);
  }, [id, open]);
  useEffect(() => {
    if (connected && id && useChat.getState().historyStatus === "failed")
      void open(id, true);
  }, [connected, id, open]);
  useEffect(() => {
    if (!id && sessionId && useChat.getState().sessionId === sessionId)
      void navigate("/chat/" + sessionId, { replace: true });
  }, [id, sessionId, navigate]);
  if (id !== sessionId || status === "loading")
    return (
      <p role="status" className="m-auto text-secondary">
        Loading conversation…
      </p>
    );
  if (status === "failed" || status === "missing")
    return (
      <section className="p-5 text-center">
        <h1 className="text-xl font-semibold">Conversation unavailable</h1>
        <p className="my-4 text-secondary">
          {status === "missing"
            ? "Check the link or start a new chat."
            : "Couldn’t load this conversation. Check your connection."}
        </p>
        {status === "failed" && (
          <button
            className="primary-action px-4"
            disabled={!connected}
            onClick={() => void open(id, true)}
          >
            Retry conversation
          </button>
        )}
        <Link to="/" className="block py-3 underline">
          Start a new chat
        </Link>
      </section>
    );
  return <Chat />;
}

export function App() {
  const session = useAuth((s) => s.session);
  const { state } = useLocation();
  const from = destination(state?.from);
  useEffect(() => {
    if (!session) return;
    let timer: number;
    function check() {
      window.clearTimeout(timer);
      const auth = useAuth.getState();
      if (!session || auth.session !== session) return;
      const now = Date.now();
      if (session.commerce.expiresAt <= now) auth.expire("commerce");
      else if (session.mcp && session.mcp.expiresAt <= now) auth.expire("mcp");
      else
        timer = window.setTimeout(
          check,
          Math.min(
            2147483647,
            Math.min(
              session.commerce.expiresAt,
              session.mcp?.expiresAt ?? Infinity,
            ) - now,
          ),
        );
    }
    check();
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [session]);
  return (
    <Routes>
      <Route element={<ProtectedRoute />}>
        <Route
          path="/approve/:snapshot/:pending?"
          element={<ExternalApproval />}
        />
        <Route element={<AppShell />}>
          <Route path="/" element={<Home />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/chat/:conversationId" element={<Home />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/orders/:orderId" element={<OrderDetail />} />
        </Route>
      </Route>
      <Route
        element={
          <div className="flex min-h-dvh flex-col">
            <header className="flex items-center px-4 py-4 sm:px-10 sm:py-6">
              <Link to="/" className="brand">
                <img src="/twiggy.svg" alt="" width="36" height="36" />
                Twiggy
              </Link>
            </header>
            <main className="flex flex-1 flex-col items-center justify-center px-4 pt-3 pb-14 sm:pb-24">
              <Outlet />
            </main>
          </div>
        }
      >
        <Route
          path="/login"
          element={
            session ? (
              <Navigate to={from} replace />
            ) : (
              <AccountForm
                key="login"
                mode="login"
                registered={state?.registered === true}
                from={from}
              />
            )
          }
        />
        <Route
          path="/signup"
          element={
            session ? (
              <Navigate to={from} replace />
            ) : (
              <AccountForm key="signup" mode="signup" from={from} />
            )
          }
        />

        <Route path="*" element={<Notice title="Page not found" />} />
      </Route>
    </Routes>
  );
}
