import type { StoreApi } from "zustand";
import * as api from "@/api/sessions";
import { ApiError } from "@/api/http";
import { useAuth } from "./auth";
import type { Chat, Turn } from "./chat";

type Status = "idle" | "loading" | "ready" | "failed";
export type Conversations = {
  sessions: api.Conversation[];
  metadata?: api.Conversation;
  listStatus: Status | "forbidden";
  historyStatus: Status | "missing";
  offset: number;
  more: boolean;
  retryMore: boolean;
  mutation?: string;
  lastMessageId?: number;
  revision: number;
  loadList: (more?: boolean) => Promise<void>;
  open: (id?: string, force?: boolean) => Promise<void>;
  newChat: () => void;
  mutate: (id: string, title?: string) => Promise<boolean>;
  clearSessions: () => void;
};
const initial = {
  sessions: [],
  metadata: undefined,
  listStatus: "idle",
  historyStatus: "idle",
  offset: 0,
  more: false,
  retryMore: false,
  mutation: undefined,
  lastMessageId: undefined,
  revision: 0,
} as const;
function unique(items: api.Conversation[]) {
  return [...new Map(items.map((item) => [item.id, item])).values()];
}
function saved(pair: api.SavedPair, index: number): Turn {
  return {
    id: -index - 1,
    user: { role: "user", content: pair.question },
    assistant: { role: "assistant", content: pair.answer },
    iteration: 0,
    phase: "completed",
    persistence: "saved",
    tools: pair.tools ?? new Map(),
    notices: [],
  };
}

export function conversations(
  set: StoreApi<Chat>["setState"],
  get: StoreApi<Chat>["getState"],
): Conversations {
  const drafts = new Map<string, string>();
  const interrupted = new Map<string, Turn[]>();
  let listing: AbortController | undefined;
  let reading: AbortController | undefined;
  let writing: AbortController | undefined;
  function request(previous?: AbortController) {
    previous?.abort();
    const controller = new AbortController();
    const { generation } = useAuth.getState();
    return {
      controller,
      signal: controller.signal,
      current: () =>
        !controller.signal.aborted &&
        generation === useAuth.getState().generation,
    };
  }
  function leave() {
    reading?.abort();
    get().stop();
    const { sessionId, draft, turns } = get();
    const key = sessionId ?? "";
    if (draft) drafts.set(key, draft);
    else drafts.delete(key);
    if (sessionId) {
      const partial = turns.filter((t) => t.persistence !== "saved");
      if (partial.length) interrupted.set(sessionId, partial);
      else if (turns.length) interrupted.delete(sessionId);
    }
  }
  function workspace(id?: string) {
    const draft = drafts.get(id ?? "") ?? "";
    drafts.delete(id ?? "");
    return {
      sessionId: id,
      draft,
      metadata: undefined,
      lastMessageId: undefined,
      turns: [],
      historyStatus: "idle" as const,
    };
  }
  return {
    ...initial,
    sessions: [],
    clearSessions() {
      listing?.abort();
      reading?.abort();
      writing?.abort();
      drafts.clear();
      interrupted.clear();
      set({ ...initial, sessions: [] });
    },
    async loadList(more = false) {
      const state = get();
      if (
        !useAuth.getState().session?.mcp ||
        (more && (!state.more || state.listStatus === "loading"))
      )
        return;
      const req = request(listing);
      listing = req.controller;
      set({ listStatus: "loading" });
      let offset = more ? state.offset : 0;
      let sessions = more ? state.sessions : [];
      try {
        let hasMore: boolean;
        do {
          const rows = await api.listConversations(offset, req.signal);
          if (!req.current()) return;
          sessions = unique([...sessions, ...rows]);
          offset += rows.length;
          hasMore = rows.length === api.pageSize;
        } while (!more && hasMore && offset < state.offset);
        const { sessionId, metadata } = get();
        set({
          sessions,
          offset,
          more: hasMore,
          listStatus: "ready",
          metadata: sessions.find((s) => s.id === sessionId) ?? metadata,
        });
      } catch (error) {
        if (req.current())
          set({
            listStatus:
              error instanceof ApiError && error.status === 403
                ? "forbidden"
                : "failed",
            retryMore: more,
          });
      }
    },
    newChat() {
      leave();
      set(workspace());
    },
    async open(id, force = false) {
      const state = get();
      if (
        !force &&
        state.sessionId === id &&
        (!id || state.historyStatus !== "failed")
      )
        return;
      leave();
      if (!id) {
        set(workspace());
        return;
      }
      if (!api.validId(id)) {
        set({ ...workspace(id), historyStatus: "missing" });
        return;
      }
      const req = request(reading);
      reading = req.controller;
      set({ ...workspace(id), historyStatus: "loading" });
      try {
        const [metadata, history] = await Promise.all([
          api.getConversation(id, req.signal),
          api.getConversationMessages(id, req.signal),
        ]);
        if (!req.current() || get().sessionId !== id) return;
        const turns = history.pairs.map(saved);
        // No request IDs in history. Prefer a matching server reply over a local partial.
        // Never mark an interrupted local request saved based on a text comparison.
        const partial = (interrupted.get(id) ?? []).filter(
          (t) =>
            t.persistence === "unsaved" ||
            !history.pairs.some(
              (p) =>
                p.question === t.user.content &&
                !!t.assistant.content &&
                p.answer.startsWith(t.assistant.content),
            ),
        );
        interrupted.delete(id);
        set({
          metadata,
          turns: [...turns, ...partial],
          lastMessageId: history.lastMessageId,
          historyStatus: "ready",
        });
      } catch (error) {
        if (!req.current()) return;
        const missing =
          error instanceof ApiError &&
          (error.status === 404 || error.status === 403);
        set({ historyStatus: missing ? "missing" : "failed" });
        if (missing)
          set({ sessions: get().sessions.filter((s) => s.id !== id) });
      }
    },
    async mutate(id, title) {
      if (get().mutation) return false;
      const req = request(writing);
      writing = req.controller;
      set({ mutation: id });
      try {
        if (title === undefined) {
          if (get().sessionId === id) get().stop();
          await api.deleteConversation(id, req.signal);
          if (!req.current()) return false;
          if (get().sessionId === id) {
            reading?.abort();
            set(workspace());
          }
          drafts.delete(id);
          interrupted.delete(id);
          set({ sessions: get().sessions.filter((s) => s.id !== id) });
        } else {
          const updated = await api.renameConversation(id, title, req.signal);
          if (!req.current()) return false;
          set({
            sessions: get().sessions.map((s) => (s.id === id ? updated : s)),
            metadata: get().sessionId === id ? updated : get().metadata,
          });
        }
        void get().loadList();
        return true;
      } catch {
        return false;
      } finally {
        if (req.current()) set({ mutation: undefined });
      }
    },
  };
}
