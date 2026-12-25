import { ToolActivity } from "@/components/tools/ToolActivity";
import Markdown from "react-markdown";
import { memo, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import type { Turn } from "@/stores/chat";

function MarkdownContent({ text }: { text: string }) {
  return (
    <div className="answer">
      <Markdown
        skipHtml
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
        ]}
        components={{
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
      className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-sm bg-orange-100 px-4 py-3 whitespace-pre-wrap"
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
  return (
    <p role="status" className="mt-2 text-xs text-secondary">
      {labels[turn.phase]}
      {turn.persistence === "saved"
        ? " · Saved"
        : turn.persistence === "unsaved"
          ? " · Not saved"
          : ""}
    </p>
  );
}
function ChatError({ turn }: { turn: Turn }) {
  return (
    <p role="alert" className="mt-2 text-sm text-error">
      {turn.assistant.content &&
        turn.phase !== "completed" &&
        "Incomplete response. "}{" "}
      {turn.error} {turn.persistence === "unknown" && "Saving is unconfirmed."}{" "}
      Changes may already have happened. Check your cart before repeating a
      request.
    </p>
  );
}
function AssistantMessage({ turn }: { turn: Turn }) {
  return (
    <div className="mt-5 flex gap-2">
      <img src="/genie.svg" alt="" className="h-8 w-10 shrink-0" />
      <div className="min-w-0 flex-1">
        <h2 className="mb-2 font-semibold">Genie</h2>
        <ToolActivity tools={turn.tools} />
        {turn.assistant.content && (
          <MarkdownContent text={turn.assistant.content} />
        )}
        {turn.notices.map((n) => (
          <p className="mt-2 rounded-lg bg-orange-50 p-2 text-sm" key={n}>
            {n}
          </p>
        ))}
        <StreamingIndicator turn={turn} />
        {(turn.error || turn.phase === "stopped") && <ChatError turn={turn} />}
      </div>
    </div>
  );
}
const Message = memo(function Message({ turn }: { turn: Turn }) {
  return (
    <article className="mx-auto mb-7 w-full max-w-[680px] shrink-0 wrap-anywhere">
      <UserMessage message={turn.user} />
      <AssistantMessage turn={turn} />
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
        {turns.map((turn) => (
          <Message key={turn.id} turn={turn} />
        ))}
      </div>
      {!following && (
        <button
          aria-label="Scroll to bottom"
          className="icon-action absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full border border-border bg-white shadow"
          onClick={bottom}
        >
          <ArrowDown />
        </button>
      )}
    </div>
  );
}
