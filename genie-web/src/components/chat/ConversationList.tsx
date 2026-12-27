import { Ellipsis, History, Pencil, Trash2, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router";
import { useChat } from "@/stores/chat";
import { useAuth } from "@/stores/auth";
import type { Conversation } from "@/api/sessions";

function group(date: string) {
  const now = new Date();
  const day = new Date(date);
  const days =
    (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) -
      Date.UTC(day.getFullYear(), day.getMonth(), day.getDate())) /
    86400000;
  return days <= 0
    ? "Today"
    : days === 1
      ? "Yesterday"
      : days <= 7
        ? "Previous 7 days"
        : "Older";
}
function title(item: Conversation) {
  return item.title.trim() || "Untitled conversation";
}

function Actions({
  item,
  close,
  done,
}: {
  item: Conversation;
  close: () => void;
  done: (deleted: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<"actions" | "rename" | "delete">("actions");
  const [name, setName] = useState(item.title);
  const [failed, setFailed] = useState(false);
  const busy = useChat((s) => !!s.mutation);
  const mutate = useChat((s) => s.mutate);
  const valid = !!name.trim() && Array.from(name.trim()).length <= 255;
  const heading =
    mode === "actions"
      ? "Conversation actions"
      : mode === "rename"
        ? "Rename conversation"
        : "Delete conversation?";
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useLayoutEffect(() => {
    const node = dialog.current!;
    if (mode === "rename") node.querySelector("input")?.select();
    else node.querySelector("button")?.focus();
  }, [mode]);
  async function submit() {
    if (busy || mode === "actions" || (mode === "rename" && !valid)) return;
    setFailed(false);
    if (await mutate(item.id, mode === "rename" ? name.trim() : undefined))
      done(mode === "delete");
    else setFailed(true);
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="action-heading"
      aria-describedby="selected-title"
      className="m-auto max-h-[90dvh] w-[min(90vw,380px)] dialog-panel"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="flex items-center justify-between">
        <h2 id="action-heading" className="text-lg font-semibold">
          {heading}
        </h2>
        <button
          className="icon-action"
          aria-label="Close actions"
          disabled={busy}
          onClick={close}
        >
          <X size={19} />
        </button>
      </div>
      <p
        id="selected-title"
        className="my-3 max-h-32 overflow-auto text-sm wrap-anywhere text-secondary"
      >
        {title(item)}
      </p>
      {mode === "actions" ? (
        <div className="border-t border-border pt-2">
          <button className="nav-link w-full" onClick={() => setMode("rename")}>
            <Pencil size={17} />
            Rename
          </button>
          <button
            className="nav-link w-full text-error"
            onClick={() => setMode("delete")}
          >
            <Trash2 size={17} />
            Delete
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {mode === "rename" ? (
            <label className="block text-sm">
              Conversation title
              <input
                className="control my-2"
                disabled={busy}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              {!valid && "Enter a title of 1–255 characters."}
            </label>
          ) : (
            <p className="text-sm">
              This permanently deletes its messages and draft. Any active reply
              will stop.
            </p>
          )}
          {failed && (
            <p role="alert" className="mt-3 text-sm text-error">
              Couldn’t confirm the change. Check the conversation before trying
              again.
            </p>
          )}
          <div className="mt-5 flex justify-end gap-3">
            <button
              className="nav-link"
              type="button"
              onClick={close}
              disabled={busy}
            >
              Cancel
            </button>
            <button
              className={
                mode === "delete" ? "destructive-action" : "primary-action px-4"
              }
              aria-busy={busy}
              disabled={busy || (mode === "rename" && !valid)}
            >
              {busy
                ? "Working…"
                : mode === "rename"
                  ? "Save title"
                  : "Delete conversation"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
export function ConversationList({ onNavigate }: { onNavigate?: () => void }) {
  const sessions = useChat((s) => s.sessions);
  const status = useChat((s) => s.listStatus);
  const more = useChat((s) => s.more);
  const retryMore = useChat((s) => s.retryMore);
  const load = useChat((s) => s.loadList);
  const connected = useAuth((s) => !!s.session?.mcp);
  const [item, select] = useState<Conversation>();
  const [notice, announce] = useState("");
  const navigate = useNavigate();
  const { pathname } = useLocation();
  function done(deleted: boolean) {
    select(undefined);
    announce(deleted ? "Conversation deleted." : "Title saved.");
    if (deleted && pathname.toLowerCase() === "/chat/" + item?.id) {
      onNavigate?.();
      void navigate("/", { replace: true });
    }
  }
  return (
    <section
      className="mt-6 flex min-h-32 flex-1 flex-col"
      aria-label="Chat history"
    >
      <h2 className="mb-2 flex items-center gap-2 px-2 text-sm font-semibold">
        <History size={17} />
        Chat history
      </h2>
      <div className="min-h-0 overflow-y-auto px-1 text-sm">
        {sessions.map((s, index) => {
          const label = group(s.updated_at);
          return (
            <div key={s.id}>
              {(!index || group(sessions[index - 1]!.updated_at) !== label) && (
                <h3 className="px-3 pt-4 pb-1 text-xs font-semibold text-secondary">
                  {label}
                </h3>
              )}
              <div className="session-row flex items-center rounded-xl">
                <NavLink
                  className="flex min-h-11 min-w-0 flex-1 items-center pl-3"
                  to={"/chat/" + s.id}
                  onClick={onNavigate}
                  title={title(s)}
                >
                  <span className="truncate">{title(s)}</span>
                </NavLink>
                <button
                  aria-label={"Actions for " + title(s)}
                  className="icon-action shrink-0"
                  disabled={!connected}
                  onClick={() => {
                    announce("");
                    select(s);
                  }}
                >
                  <Ellipsis size={17} />
                </button>
              </div>
            </div>
          );
        })}
        {status === "loading" && (
          <div role="status" className="grid gap-3 p-2 text-secondary">
            <span className="sr-only">Loading conversations</span>
            {[1, 2, 3].map((i) => (
              <div aria-hidden key={i} className="h-6 skeleton" />
            ))}
          </div>
        )}
        {status === "ready" && !sessions.length && (
          <p className="px-2 pt-2 text-secondary">
            No conversations yet. Send a message to start one.
          </p>
        )}
        {status === "forbidden" && (
          <p role="alert" className="p-2 text-secondary">
            You don’t have permission to view chat history.
          </p>
        )}
        {status === "failed" && (
          <p className="p-2 text-secondary">Couldn’t load chats.</p>
        )}
        {(status === "failed" || (more && status === "ready")) && (
          <button
            className="nav-link w-full"
            disabled={!connected}
            onClick={() => void load(status === "failed" ? retryMore : more)}
          >
            {status === "failed" ? "Retry history" : "Load more"}
          </button>
        )}
      </div>
      {notice && (
        <p role="status" className="p-2 text-xs">
          {notice}
        </p>
      )}
      {item && connected && (
        <Actions item={item} close={() => select(undefined)} done={done} />
      )}
    </section>
  );
}
