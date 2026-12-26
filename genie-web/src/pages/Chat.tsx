import { useChat } from "@/stores/chat";
import { MessageList } from "@/components/chat/MessageList";
import {
  ArrowUpRight,
  Flame,
  Leaf,
  Pizza,
  Store,
  Utensils,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useRef } from "react";
import { useAuth } from "@/stores/auth";
import { Composer } from "@/components/chat/Composer";

const suggestions = [
  ["Find pizza near me", Pizza, "bg-orange-100 text-orange-800"],
  ["Meals under ₹200", Wallet, "bg-sky-100 text-sky-800"],
  ["Vegetarian meals", Leaf, "bg-green-100 text-green-800"],
  ["Help me choose dinner", Utensils, "bg-violet-100 text-violet-800"],
  ["Popular restaurants", Store, "bg-amber-100 text-amber-800"],
  ["Something spicy", Flame, "bg-rose-100 text-rose-800"],
] as const;

function PromptCard({
  icon: Icon,
  label,
  tint,
  select,
}: {
  icon: LucideIcon;
  label: string;
  tint: string;
  select: () => void;
}) {
  return (
    <button className="prompt-card" onClick={select}>
      <span className={`prompt-icon ${tint}`}>
        <Icon aria-hidden size={20} />
      </span>
      <span>{label}</span>
      <ArrowUpRight
        aria-hidden
        size={16}
        className="ml-auto shrink-0 text-secondary max-sm:hidden"
      />
    </button>
  );
}

export function Chat() {
  const firstName = useAuth((s) => s.session?.user.name.trim().split(/\s+/)[0]);
  const {
    draft,
    edit: setDraft,
    turns,
    active,
    send,
    stop,
    historyStatus,
    sessionId,
    open,
  } = useChat();
  const connected = useAuth((s) => !!s.session?.mcp);
  const input = useRef<HTMLTextAreaElement>(null);
  function select(text: string) {
    setDraft(text);
    input.current?.focus();
  }
  return (
    <div className="chat">
      {historyStatus === "ready" && (
        <p className="mx-auto px-4 pt-3 text-center text-xs text-secondary">
          {turns.length
            ? "History includes up to the last 10 saved turns."
            : "No saved messages yet."}
        </p>
      )}
      {!active && sessionId && turns.some((t) => t.persistence !== "saved") && (
        <button
          className="mx-auto p-2 text-sm underline"
          disabled={!connected}
          onClick={() => void open(sessionId, true)}
        >
          Check saved history
        </button>
      )}
      {turns.length ? (
        <MessageList turns={turns} />
      ) : (
        <div
          className="transcript"
          role="region"
          aria-label="Conversation"
          tabIndex={0}
        >
          <section className="welcome">
            <img
              src="/genie.svg"
              alt=""
              className="mascot"
              width="260"
              height="194"
            />
            <p className="greeting">Hi{firstName ? `, ${firstName}` : ""}!</p>
            <h1>What are you craving today?</h1>
            <p className="intro">
              Tell me a dish, a budget or a craving. I’ll help you pick a meal.
            </p>
            <div
              className="prompts"
              role="group"
              aria-label="Suggested prompts"
            >
              {suggestions.map(([label, icon, tint]) => (
                <PromptCard
                  key={label}
                  label={label}
                  icon={icon}
                  tint={tint}
                  select={() => select(label)}
                />
              ))}
            </div>
          </section>
        </div>
      )}
      <Composer
        onSend={connected ? send : undefined}
        onStop={active ? stop : undefined}
        draft={draft}
        input={input}
        onChange={setDraft}
      />
    </div>
  );
}
