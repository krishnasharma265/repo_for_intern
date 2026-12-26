import { useCheckout } from "./checkout";
import { useCart } from "@/stores/cart";
import { recordTool, settleTools, type Executions } from "./tools";
import { canonicalName, type ToolName } from "@/config/toolLabels";
import { conversations, type Conversations } from "./conversations";
import { create } from "zustand";
import { streamChat } from "@/api/genie";
import { ApiError } from "@/api/http";
import { invalid, type ConversationId, type GenieEvent } from "@/types/events";
import { useAuth, onAccountReset } from "./auth";

type Phase =
  | "connecting"
  | "waiting"
  | "generating"
  | "operating"
  | "saving"
  | "completed"
  | "failed"
  | "stopped";
type CommerceNotice =
  | {
      type: "cart.updated";
      source: ToolName;
      success: boolean;
      refreshRequired: boolean;
      version?: number;
    }
  | { type: "checkout.invalidated"; source: ToolName }
  | { type: "checkout.prepared"; cartVersion: number }
  | { type: "checkout.error" };
export type Turn = {
  id: number;
  user: { role: "user"; content: string };
  assistant: { role: "assistant"; content: string };
  phase: Phase;
  iteration: number;
  executionId?: string;
  tools: Executions;
  commerce?: CommerceNotice[];
  notices: string[];
  persistence: "unknown" | "saved" | "unsaved";
  error?: string;
};
export type Chat = Conversations & {
  draft: string;
  sessionId?: ConversationId;
  turns: Turn[];
  active?: number;
  edit: (draft: string) => void;
  send: () => Promise<void>;
  stop: () => void;
  disconnect: () => void;
  reset: () => void;
};

const cartNotice = {
  attempt:
    "Cart change attempted. Previous checkout details are no longer valid.",
  updated: "Cart updated. Check your cart before repeating a change.",
  checked: "Cart checked.",
  uncertain:
    "Cart status uncertain. Check your cart before repeating a change.",
};

function dispatch(turn: Turn, e: GenieEvent): Turn {
  const t = { ...turn };
  function notice(value: string) {
    if (!t.notices.includes(value)) t.notices = [...t.notices, value];
  }
  function commerce(event: CommerceNotice) {
    if ((t.commerce?.length ?? 0) >= 512) invalid();
    t.commerce = [...(t.commerce ?? []), event];
  }
  switch (e.type) {
    case "session.ready":
    case "agent.started":
      if (e.type === "agent.started") t.executionId = e.data.execution_id;
      t.phase = "waiting";
      break;
    case "agent.thinking":
    case "response.delta":
    case "response.intermediate": {
      const { iteration } = e.data;
      if (iteration < t.iteration) invalid();
      if (iteration !== t.iteration || e.type === "response.intermediate")
        t.assistant = { role: "assistant", content: "" };
      t.iteration = iteration;
      t.phase = "waiting";
      if (e.type === "response.delta") {
        const content = t.assistant.content + e.data.content;
        if (content.length > 1048576) invalid();
        t.assistant = { role: "assistant", content };
        t.phase = "generating";
      }
      break;
    }
    case "response.completed":
      t.assistant = { role: "assistant", content: e.data.content };
      t.phase = "saving";
      break;
    case "tool.started":
    case "tool.completed": {
      if (t.error) break;
      if (
        e.type === "tool.completed" &&
        e.data.success &&
        ["search_restaurants", "search_dishes", "get_restaurant_menu"].includes(
          e.data.tool_name,
        )
      ) {
        const city = useAuth.getState().profile?.city;
        if (city)
          notice(
            "Saved delivery city: " +
              city +
              ". Searching elsewhere does not change it. Update your profile to order in another city.",
          );
      }
      t.tools = recordTool(t.tools, e);
      t.phase = Array.from(t.tools.values()).some((v) => v.status === "running")
        ? "operating"
        : "waiting";
      break;
    }
    case "cart.updated":
      commerce({
        type: e.type,
        source: canonicalName(e.data.source),
        success: e.data.success,
        refreshRequired: e.data.refresh_required,
        version: e.data.refresh_required ? undefined : e.data.cart.version,
      });
      if (e.data.refresh_required) {
        t.notices = t.notices.filter((n) => n !== cartNotice.updated);
      }
      if (e.data.refresh_required && e.data.rejected) {
        t.notices = t.notices.filter(
          (n) => n !== cartNotice.attempt && n !== cartNotice.updated,
        );
        break;
      }
      notice(
        e.data.refresh_required
          ? cartNotice.uncertain
          : e.data.source === "get_cart"
            ? cartNotice.checked
            : cartNotice.updated,
      );
      break;
    case "checkout.invalidated":
      commerce({ type: e.type, source: canonicalName(e.data.source) });
      notice(cartNotice.attempt);
      break;
    case "checkout.prepared":
      commerce({ type: e.type, cartVersion: e.data.cart_version });
      notice("Checkout preview received. Review and approve in checkout.");
      break;
    case "checkout.error":
      commerce({ type: e.type });
      notice("Checkout preview unavailable.");
      break;
    case "memory.saved":
      t.persistence = "saved";
      break;
    case "agent.error":
      t.tools = settleTools(t.tools);
      t.phase = "failed";
      t.error =
        "Genie encountered a problem. Check the outcome before trying again.";
      break;
    case "agent.completed":
      t.tools = settleTools(t.tools);
      t.persistence = e.data.memory_saved ? "saved" : "unsaved";
      t.phase = e.data.status === "completed" ? "completed" : "failed";
      if (t.phase === "failed" && e.data.failure_kind && t.assistant.content) {
        t.notices = t.notices.filter(
          (n) =>
            n !== cartNotice.attempt &&
            n !== cartNotice.uncertain &&
            n !== cartNotice.updated &&
            n !== cartNotice.checked,
        );
      } else if (e.data.status === "iteration_limit")
        t.error = "Genie reached its step limit.";
      else if (t.phase === "failed")
        t.error = "Genie couldn’t finish this request.";
      else if (!e.data.memory_saved)
        t.error =
          "The response wasn’t saved. Future replies may lack this context.";
      break;
    default:
      e satisfies never;
  }
  return t;
}
function failure(error: unknown) {
  if (error instanceof ApiError) {
    switch (error.status) {
      case 401:
        return "Reconnect Genie, then send again when ready.";
      case 403:
        return "You don’t have permission to use this conversation.";
      case 404:
        return "Conversation unavailable. Start a new chat.";
      case 422:
        return "Check your message and try again.";
      case 502:
      case 503:
        return "Genie is unavailable. Try again later.";
    }
    if (error.kind === "invalid-response")
      return "The reply was incomplete or unreadable.";
  }
  return "Connection interrupted. Check your network.";
}
let sequence = 0;
let controller: AbortController | undefined;
const empty = { draft: "", sessionId: undefined, active: undefined, turns: [] };
export const useChat = create<Chat>((set, get) => {
  function replace(turn: Turn, active?: number, sessionId = get().sessionId) {
    set({ turns: [...get().turns.slice(0, -1), turn], active, sessionId });
  }
  function interrupt(error?: string, uncertain = true) {
    const { active, turns } = get();
    if (!active) return;
    controller?.abort();
    useCart.getState().end(uncertain);
    const turn = turns.at(-1)!;
    replace({
      ...turn,
      tools: settleTools(turn.tools, !error),
      phase: error ? "failed" : "stopped",
      error,
    });
  }
  return {
    ...conversations(set, get),
    ...empty,
    edit: (draft) => set({ draft }),
    stop: () => interrupt(),
    disconnect: () => {
      const { active, turns, draft, edit } = get();
      if (!active) return;
      const turn = turns.at(-1)!;
      if (!draft && turn.phase === "connecting") edit(turn.user.content);
      interrupt(
        "Genie access expired. Reconnect before sending another request.",
      );
    },
    reset: () => {
      controller?.abort();
      get().clearSessions();
      set(empty);
    },
    async send() {
      const { draft, sessionId, active, turns } = get();
      const { generation, session } = useAuth.getState();
      if (
        active ||
        useCart.getState().pending ||
        useCart.getState().checkout ||
        get().historyStatus === "loading" ||
        get().historyStatus === "missing" ||
        get().historyStatus === "failed" ||
        (sessionId && get().mutation === sessionId) ||
        !session?.mcp ||
        !draft.trim() ||
        Array.from(draft).length > 4000
      )
        return;
      useCart.getState().begin();
      const id = ++sequence;
      const request = new AbortController();
      controller = request;
      const current = () =>
        get().active === id && useAuth.getState().generation === generation;
      let turn: Turn = {
        id,
        user: { role: "user", content: draft },
        assistant: { role: "assistant", content: "" },
        phase: "connecting",
        iteration: 0,
        tools: new Map(),
        notices: [],
        persistence: "unknown",
      };
      set({ active: id, turns: [...turns, turn], draft: "" });
      try {
        await streamChat(
          { message: draft, session_id: sessionId },
          request.signal,
          (e) => {
            if (!current()) return;

            const alreadySaved = turn.persistence === "saved";
            turn = dispatch(turn, e);
            useCart.getState().event(e);
            if (e.type === "agent.completed")
              useCart
                .getState()
                .end(e.data.status === "failed" && !e.data.failure_kind);
            useCheckout.getState().event(e);
            replace(
              turn,
              e.type === "agent.completed" ? undefined : id,
              e.type === "session.ready" ? e.data.session_id : undefined,
            );
            if (
              (e.type === "session.ready" && !sessionId) ||
              (e.type === "agent.completed" && !alreadySaved) ||
              e.type === "memory.saved"
            )
              set({ revision: get().revision + 1 });
          },
        );
      } catch (error) {
        if (!current()) return;
        if (error instanceof ApiError && error.status === 401 && !get().draft)
          set({ draft });
        interrupt(
          turn.error ?? failure(error),
          !(error instanceof ApiError && error.kind === "http"),
        );
      } finally {
        if (controller === request) controller = undefined;
      }
    },
  };
});
onAccountReset(() => useChat.getState().reset());
useAuth.subscribe((state, previous) => {
  if (state.session && !state.session.mcp && previous.session?.mcp) {
    useChat.getState().disconnect();
  }
});
