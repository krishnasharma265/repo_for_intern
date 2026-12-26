import { useCart } from "@/stores/cart";
import { ArrowUp, Square } from "lucide-react";
import { useLayoutEffect, type RefObject } from "react";

type Props = {
  input: RefObject<HTMLTextAreaElement | null>;
  draft: string;
  onChange: (draft: string) => void;
  onSend?: () => void;
  onStop?: () => void;
};
export function Composer({ input, draft, onChange, onSend, onStop }: Props) {
  const length = Array.from(draft).length;
  const pending = useCart((s) => s.pending || s.checkout);
  const valid = !pending && !!draft.trim() && length <= 4000;
  useLayoutEffect(() => {
    const element = input.current!;
    const resize = () => {
      element.style.setProperty("height", "auto");
      element.style.setProperty("height", `${element.scrollHeight}px`);
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [draft, input]);
  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && !onStop) onSend?.();
      }}
    >
      <div className="composer-field">
        <textarea
          ref={input}
          rows={1}
          value={draft}
          aria-label="Message Genie"
          aria-describedby="composer-hint"
          aria-invalid={length > 4000}
          placeholder="Ask Genie about food…"
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key !== "Enter" ||
              e.shiftKey ||
              e.nativeEvent.isComposing ||
              e.keyCode === 229
            )
              return;
            e.preventDefault();
            if (valid && onSend && !onStop)
              e.currentTarget.form?.requestSubmit();
          }}
        />
        {onStop ? (
          <button
            type="button"
            aria-label="Stop generation"
            className="send stop-action"
            onClick={onStop}
          >
            <Square aria-hidden size={16} fill="currentColor" /> Stop
          </button>
        ) : (
          <button
            className="send"
            type="submit"
            aria-label="Send message"
            aria-describedby="composer-hint"
            disabled={!onSend || !valid}
          >
            <ArrowUp aria-hidden size={20} />
          </button>
        )}
      </div>
      <p
        id="composer-hint"
        className="mt-2 flex flex-wrap items-center justify-center gap-1.5 text-center text-xs text-secondary"
      >
        {pending
          ? "Wait for the cart update before sending."
          : !onSend
            ? "Reconnect Genie to send."
            : "Genie uses AI. Check details before ordering."}
        {length > 4000 && (
          <span role="alert" className="text-error">
            Limit your message to 4,000 characters.
          </span>
        )}
      </p>
    </form>
  );
}
