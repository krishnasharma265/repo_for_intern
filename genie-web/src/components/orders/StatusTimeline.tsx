import { orderLabels, when, stages } from "@/config/orderStatus";
import type { Status, Tracking } from "@/types/orders";
export function StatusBadge({ status }: { status: Status }) {
  const { label, icon: Icon, tone } = orderLabels[status];
  return (
    <span className={"status-badge " + tone}>
      <Icon size={16} aria-hidden />
      {label}
    </span>
  );
}
export function StatusTimeline({ tracking: t }: { tracking: Tracking }) {
  const actual = new Map(t.history.map((entry) => [entry.status, entry]));
  const future = orderLabels[t.status].terminal
    ? []
    : stages.slice(stages.indexOf(t.status) + 1);
  const rows = [...new Set([...actual.keys(), t.status, ...future])];
  return (
    <ol className="order-steps" aria-label="Status history">
      {rows.map((status) => {
        const entry = actual.get(status);
        const current = status === t.status;
        const { label, icon: Icon } = orderLabels[status];
        return (
          <li
            key={status}
            aria-current={current ? "step" : undefined}
            className={!entry && !current ? "future" : ""}
          >
            <span className="step-icon">
              <Icon aria-hidden size={18} />
            </span>
            <div>
              <p className="font-semibold">
                {label}
                {current && (
                  <span className="status-badge tone-pending ml-2">
                    Current
                  </span>
                )}
              </p>
              {entry ? (
                <time className="tabular-nums" dateTime={entry.created_at}>
                  {when(entry.created_at)}
                </time>
              ) : (
                !current && <small>Expected</small>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
