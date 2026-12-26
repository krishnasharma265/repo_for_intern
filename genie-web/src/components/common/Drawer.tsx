import { X } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";

type Props = {
  title: string;
  side: "left" | "right";
  onDismiss: () => void;
  children: ReactNode;
};
export function Drawer({ title, side, onDismiss, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const trigger = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      className={`drawer ${side}`}
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onDismiss();
      }}
    >
      <div className="flex h-full flex-col">
        <div className="flex min-h-16 items-center justify-between border-b border-border bg-background px-4">
          <h2 className="text-section font-bold tracking-heading">{title}</h2>
          <button
            className="icon-action"
            aria-label={`Close ${title.toLowerCase()}`}
            onClick={onDismiss}
          >
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
