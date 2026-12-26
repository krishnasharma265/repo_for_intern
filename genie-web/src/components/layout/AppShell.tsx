import { CheckoutDialog } from "@/components/checkout/CheckoutDialog";
import { useCart } from "@/stores/cart";
import { useCartSync } from "@/hooks/useCartSync";
import { Browse } from "@/components/restaurants/Browse";
import { Utensils } from "lucide-react";
import { useChat } from "@/stores/chat";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router";
import {
  ChevronDown,
  LogOut,
  MapPin,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShoppingBag,
  Sparkles,
  UserRound,
} from "lucide-react";
import { useAuth } from "@/stores/auth";
import { AccountForm } from "@/pages/AccountForm";
import { Navigation } from "./Navigation";
import { Drawer } from "@/components/common/Drawer";
import { CartPanel } from "@/components/cart/CartPanel";
import "@/styles/layout.css";

function Account({ logout }: { logout: () => void }) {
  const user = useAuth((s) => s.session?.user);
  const panel = useRef<HTMLDivElement>(null);
  const initials = user?.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  return (
    <>
      <button
        className="account-toggle"
        popoverTarget="account-actions"
        aria-label="Account menu"
      >
        <span>{initials || <UserRound size={18} />}</span>
        <ChevronDown size={16} />
      </button>
      <div
        id="account-actions"
        className="account-popover"
        popover="auto"
        ref={panel}
      >
        <div className="border-b border-border p-3 wrap-anywhere">
          <p className="font-semibold">{user?.name}</p>
          <p className="text-sm text-secondary">{user?.email}</p>
        </div>
        <Link
          className="nav-link"
          to="/profile"
          onClick={() => panel.current?.hidePopover()}
        >
          <UserRound />
          Your profile
        </Link>
        <button className="nav-link w-full" onClick={logout}>
          <LogOut />
          Sign out
        </button>
      </div>
    </>
  );
}

function viewport() {
  if (window.innerWidth < 768) return "mobile";
  if (window.innerWidth < 1200) return "tablet";
  return "desktop";
}

export function AppShell() {
  const { session, profile, profileState, loadProfile, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  useLayoutEffect(() => {
    const chat = useChat.getState();
    if (
      location.pathname !== "/" &&
      location.pathname !== "/chat/" + chat.sessionId
    )
      chat.stop();
  }, [location.pathname]);
  useLayoutEffect(() => () => useChat.getState().stop(), []);
  const [catalog, setCatalog] = useState<{ key: string; open: boolean }>();
  const showCatalog = (open: boolean) =>
    setCatalog({ key: location.key, open });
  const browseButton = useRef<HTMLButtonElement>(null);
  const chatRoute =
    location.pathname === "/" || location.pathname.startsWith("/chat/");
  const browsing =
    chatRoute &&
    (catalog?.key === location.key
      ? catalog.open
      : location.state?.browse === true);
  function closeBrowse() {
    showCatalog(false);
    browseButton.current?.focus();
  }
  const [size, setSize] = useState(viewport);
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState<"nav" | "cart" | null>(null);
  const shell = useRef<HTMLDivElement>(null);
  const mobile = size === "mobile";
  const desktop = size === "desktop";
  const compact = !desktop || collapsed;
  const expired = !!session && !session.mcp;

  useEffect(() => {
    if (profileState === "idle") void loadProfile();
  }, [loadProfile, profileState]);

  useEffect(() => {
    const visual = window.visualViewport;
    function resize() {
      const next = viewport();
      if (size !== next) {
        setSize(next);
        setDrawer(null);
      }
      const element = shell.current;
      if (element && visual && visual.scale === 1) {
        element.style.height = `${visual.height}px`;
        element.style.top = `${visual.offsetTop}px`;
      }
    }
    resize();
    window.addEventListener("resize", resize);
    visual?.addEventListener("resize", resize);
    visual?.addEventListener("scroll", resize);
    return () => {
      window.removeEventListener("resize", resize);
      visual?.removeEventListener("resize", resize);
      visual?.removeEventListener("scroll", resize);
    };
  }, [size]);

  useCartSync();
  const count = useCart((s) => s.cart?.total_items);
  const browseFood =
    chatRoute && !expired
      ? () => {
          setDrawer(null);
          showCatalog(true);
        }
      : undefined;
  const revision = useChat((s) => s.revision);
  useEffect(() => {
    if (session?.mcp) void useChat.getState().loadList();
  }, [session?.mcp, revision]);

  function signOut() {
    logout();
    navigate("/login", { replace: true });
  }
  const close = () => setDrawer(null);
  const openNavigation = () => setDrawer("nav");
  const title =
    profile?.city ||
    (profileState === "loading"
      ? "Loading location…"
      : "Set delivery location");
  return (
    <div ref={shell} className={`app-shell ${compact ? "rail" : ""}`}>
      <a href="#workspace" className="skip">
        Skip to workspace
      </a>
      <header className="app-header">
        <div className="brand-area">
          {mobile && (
            <button
              className="icon-action"
              aria-label="Open navigation"
              onClick={openNavigation}
            >
              <Menu />
            </button>
          )}
          <Link
            to="/"
            onClick={() => useChat.getState().newChat()}
            aria-label="Twiggy"
            className="brand"
          >
            <img src="/twiggy.svg" alt="" width="34" height="34" />
            {!compact && "Twiggy"}
          </Link>
          {desktop && !compact && (
            <button
              className="icon-action"
              aria-label="Collapse sidebar"
              onClick={() => setCollapsed(true)}
            >
              <PanelLeftClose />
            </button>
          )}
        </div>
        <div className="header-content">
          <div className="genie-title">
            <Sparkles size={21} strokeWidth={2.1} />
            Genie
          </div>
          <Link
            to="/profile"
            className="location"
            title={"Saved delivery city · " + title}
          >
            <MapPin size={17} />
            <span className="truncate">{title}</span>
            <ChevronDown size={15} />
          </Link>
          {chatRoute && !expired && (
            <button
              ref={browseButton}
              className="browse-toggle outline-action px-3"
              aria-label="Browse food"
              aria-pressed={browsing}
              onClick={() => (browsing ? closeBrowse() : showCatalog(true))}
            >
              <Utensils aria-hidden size={18} />
              <span>
                Browse<span className="max-md:hidden"> food</span>
              </span>
            </button>
          )}
          {!desktop && (
            <button
              className="icon-action"
              aria-label="Open cart"
              style={{ position: "relative" }}
              onClick={() => {
                setDrawer("cart");
                void useCart.getState().refresh();
              }}
            >
              <ShoppingBag />
              {!!count && (
                <span className="absolute top-0 right-0 bg-primary-edge text-white rounded-full text-xs font-semibold px-1">
                  {count}
                </span>
              )}
            </button>
          )}
          <Account logout={signOut} />
        </div>
      </header>
      {!mobile && (
        <div className="sidebar">
          {compact && (
            <button
              className="icon-action mx-auto mt-3"
              aria-label={desktop ? "Expand sidebar" : "Open navigation"}
              onClick={() => (desktop ? setCollapsed(false) : openNavigation())}
            >
              <PanelLeftOpen />
            </button>
          )}
          <Navigation
            compact={compact}
            onHistory={() => (desktop ? setCollapsed(false) : openNavigation())}
            onLogout={signOut}
          />
        </div>
      )}
      <main id="workspace" tabIndex={-1} className="workspace">
        {profile?.delivery_city_supported === false &&
          location.pathname !== "/profile" && (
            <p role="alert" className="feedback tone-warning shrink-0">
              Delivery isn't available in {profile.city}. Choose a supported
              city before ordering.{" "}
              <Link
                className="underline font-semibold"
                to="/profile"
                onClick={() => {
                  close();
                  showCatalog(false);
                }}
              >
                Update profile
              </Link>
            </p>
          )}
        {expired && (
          <div className="renew-area">
            <AccountForm mode="renew" />
          </div>
        )}
        {browsing && !expired && (
          <Browse
            key={session?.user.id}
            city={profile?.city}
            close={closeBrowse}
          />
        )}
        <div
          hidden={browsing && !expired}
          className={chatRoute ? "workspace-home" : "workspace-page"}
        >
          <Outlet />
        </div>
      </main>
      {desktop && <CartPanel browse={browseFood} />}
      {drawer === "nav" && !expired && (
        <Drawer title="Twiggy" side="left" onDismiss={close}>
          <Navigation onNavigate={close} onLogout={signOut} />
        </Drawer>
      )}
      {drawer === "cart" && (
        <Drawer title="Your cart" side="right" onDismiss={close}>
          <CartPanel drawer close={close} browse={browseFood} />
        </Drawer>
      )}
      <CheckoutDialog
        profile={close}
        leave={(browse) => {
          close();
          if (!chatRoute) navigate("/", { state: { browse } });
          showCatalog(browse);
        }}
      />
    </div>
  );
}
