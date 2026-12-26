import { ConversationList } from "@/components/chat/ConversationList";
import { useChat } from "@/stores/chat";
import { History, LogOut, Plus, ReceiptText, UserRound } from "lucide-react";
import { NavLink } from "react-router";
import { useAuth } from "@/stores/auth";

type Props = {
  compact?: boolean;
  onHistory?: () => void;
  onNavigate?: () => void;
  onLogout: () => void;
};
export function Navigation({
  compact = false,
  onHistory,
  onNavigate,
  onLogout,
}: Props) {
  const user = useAuth((s) => s.session?.user);
  return (
    <nav className={`navigation ${compact ? "compact" : ""}`} aria-label="Main">
      <NavLink
        to="/"
        end
        title="New chat"
        aria-label="New chat"
        className="secondary-action new-chat"
        onClick={() => {
          useChat.getState().newChat();
          onNavigate?.();
        }}
      >
        <Plus size={20} />
        {!compact && "New chat"}
      </NavLink>
      {compact ? (
        <button
          className="nav-link"
          aria-label="Chat history"
          title="Chat history"
          onClick={onHistory}
        >
          <History />
        </button>
      ) : (
        <ConversationList onNavigate={onNavigate} />
      )}
      <div className="mt-auto grid gap-1 pt-3">
        <NavLink
          className="nav-link"
          title="My orders"
          aria-label="My orders"
          to="/orders"
          onClick={onNavigate}
        >
          <ReceiptText />
          {!compact && "My orders"}
        </NavLink>
        <NavLink
          className="nav-link"
          title="Profile"
          aria-label="Profile"
          to="/profile"
          onClick={onNavigate}
        >
          <UserRound />
          {!compact && "Profile"}
        </NavLink>
      </div>
      <div className="mt-3 flex items-center gap-1 border-t border-border pt-4">
        {!compact && (
          <div className="min-w-0 flex-1 pl-2">
            <p className="truncate text-sm font-semibold">{user?.name}</p>
            <p className="truncate text-sm text-secondary">{user?.email}</p>
          </div>
        )}
        <button
          title="Sign out"
          className="icon-action text-secondary"
          aria-label="Sign out"
          onClick={onLogout}
        >
          <LogOut size={19} />
        </button>
      </div>
    </nav>
  );
}
