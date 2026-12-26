import { ToolActivity } from "@/components/tools/ToolActivity";
import remarkGfm from "remark-gfm";
import Markdown from "react-markdown";
import { memo, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, LoaderCircle } from "lucide-react";
import type { Turn } from "@/stores/chat";

function MarkdownContent({ text }: { text: string }) {
  return (
    <div className="answer">
      <Markdown
        skipHtml
        remarkPlugins={[remarkGfm]}
        allowedElements={[
          "p",
          "strong",
          "em",
          "ul",
          "ol",
          "li",
          "a",
          "code",
          "pre",
          "blockquote",
          "h1",
          "h2",
          "h3",
          "h4",
          "h5",
          "h6",
          "br",
          "hr",
          "table",
          "thead",
          "tbody",
          "tr",
          "th",
          "td",
          "del",
        ]}
        components={{
          table: ({ children }) => (
            <div
              className="answer-table"
              tabIndex={0}
              role="region"
              aria-label="Scrollable table"
            >
              <table>{children}</table>
            </div>
          ),
          a: ({ href, children }) =>
            href && /^https:\/\//i.test(href) ? (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            ) : (
              <>{children}</>
            ),
        }}
      >
        {text}
      </Markdown>
    </div>
  );
}
function UserMessage({ message }: { message: Turn["user"] }) {
  return (
    <p
      aria-label="You"
      className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-sm border border-border bg-surface px-4 py-2.5 whitespace-pre-wrap"
    >
      {message.content}
    </p>
  );
}
const labels = {
  connecting: "Connecting to Genie…",
  waiting: "Waiting for Genie…",
  generating: "Generating response…",
  operating: "Performing an operation…",
  saving: "Saving conversation…",
  completed: "Response complete",
  failed: "Response failed",
  stopped: "Response stopped",
};
function StreamingIndicator({ turn }: { turn: Turn }) {
  const working = !["completed", "stopped", "failed"].includes(turn.phase);
  return (
    <p
      role="status"
      className={
        working
          ? "loading-inline mt-2 text-primary-edge"
          : "mt-2 text-xs text-secondary"
      }
    >
      {working && <LoaderCircle className="spinner" aria-hidden />}
      {labels[turn.phase]}
      {turn.persistence === "saved"
        ? " · Saved"
        : turn.persistence === "unsaved"
          ? " · Not saved"
          : ""}
    </p>
  );
}
function ChatError({
  turn,
  showRecovery,
}: {
  turn: Turn;
  showRecovery: boolean;
}) {
  return (
    <p role="alert" className="feedback tone-error mt-2">
      {turn.assistant.content &&
        turn.phase !== "completed" &&
        "Incomplete response. "}{" "}
      {turn.error} {turn.persistence === "unknown" && "Saving is unconfirmed."}{" "}
      {showRecovery && (
        <span className="block font-semibold">
          Changes may already have happened. Check your cart before repeating a
          request.
        </span>
      )}
    </p>
  );
}
function AssistantMessage({
  turn,
  showRecovery,
}: {
  turn: Turn;
  showRecovery: boolean;
}) {
  return (
    <div className="mt-4 flex gap-3 max-sm:gap-2">
      <img src="/genie.svg" alt="" className="h-8 w-10 shrink-0 max-sm:w-7" />
      <div className="min-w-0 flex-1">
        <h2 className="mb-1 font-semibold">Genie</h2>
        <ToolActivity tools={turn.tools} />
        {turn.assistant.content && (
          <MarkdownContent text={turn.assistant.content} />
        )}
        {turn.notices.map((n) => (
          <p className="mt-2 rounded-lg bg-primary-soft p-2 text-sm" key={n}>
            {n}
          </p>
        ))}
        <StreamingIndicator turn={turn} />
        {(turn.error || turn.phase === "stopped") && (
          <ChatError turn={turn} showRecovery={showRecovery} />
        )}
      </div>
    </div>
  );
}
const Message = memo(function Message({
  turn,
  showRecovery,
}: {
  turn: Turn;
  showRecovery: boolean;
}) {
  return (
    <article className="mx-auto mb-7 w-full max-w-[680px] shrink-0 wrap-anywhere">
      <UserMessage message={turn.user} />
      <AssistantMessage turn={turn} showRecovery={showRecovery} />
    </article>
  );
});

function useAutoScroll(turns: Turn[]) {
  const ref = useRef<HTMLDivElement>(null);
  const [following, setFollowing] = useState(true);
  function bottom() {
    const node = ref.current!;
    node.scrollTop = node.scrollHeight;
  }
  useLayoutEffect(() => {
    if (following) bottom();
  }, [following, turns]);
  function track() {
    const node = ref.current!;
    setFollowing(node.scrollHeight - node.clientHeight - node.scrollTop < 48);
  }
  return { ref, following, track, bottom };
}
export function MessageList({ turns }: { turns: Turn[] }) {
  const { ref, following, track, bottom } = useAutoScroll(turns);
  // Keep each failure visible, with the shared retry caution once per failed sequence.
  const needsRecovery = (turn: Turn | undefined) =>
    !!turn?.error || turn?.phase === "stopped";
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        className="transcript"
        role="region"
        aria-label="Conversation"
        tabIndex={0}
        ref={ref}
        onScroll={track}
      >
        {turns.map((turn, index) => (
          <Message
            key={turn.id}
            turn={turn}
            showRecovery={!needsRecovery(turns[index + 1])}
          />
        ))}
      </div>
      {!following && (
        <button
          aria-label="Scroll to bottom"
          className="icon-action absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full border border-border bg-surface shadow"
          onClick={bottom}
        >
          <ArrowDown />
        </button>
      )}
    </div>
  );
}
