import { memo } from "react";
import {
  ChevronDown,
  CircleCheck,
  CircleAlert,
  LoaderCircle,
  PauseCircle,
  TriangleAlert,
} from "lucide-react";
import { presentation } from "@/config/toolLabels";
import type { Executions, ToolExecution, ToolStatus } from "@/stores/tools";

const states = {
  running: { icon: LoaderCircle, label: "Running", color: "text-orange-800" },
  success: { icon: CircleCheck, label: "Completed", color: "text-green-800" },
  failed: { icon: CircleAlert, label: "Failed", color: "text-red-800" },
  interrupted: {
    icon: PauseCircle,
    label: "Interrupted",
    color: "text-secondary",
  },
  unknown: {
    icon: TriangleAlert,
    label: "Outcome unknown",
    color: "text-amber-900",
  },
} satisfies Record<ToolStatus, unknown>;

function details(tool: ToolExecution) {
  const meta = presentation(tool.name);
  switch (tool.status) {
    case "running":
      return meta.running + "…";
    case "success":
      return meta.success;
    case "failed":
      return (
        meta.failure +
        (meta.mutation ? " Check your cart before repeating this change." : "")
      );
    case "interrupted":
      return "Stopped watching this operation before a result arrived.";
    case "unknown":
      return meta.mutation
        ? "Your cart may have changed. Check it before repeating this request."
        : "No reliable result is available for this operation.";
  }
}
function ToolExecutionCard({
  tool,
  index,
  repeated,
}: {
  tool: ToolExecution;
  index: number;
  repeated: boolean;
}) {
  const { icon: Icon, label, running } = presentation(tool.name);
  const { icon: Status, label: status, color } = states[tool.status];
  return (
    <li>
      <details className="group">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-xl px-3 py-2 hover:bg-orange-50 focus-visible:outline-offset-[-3px]">
          <Icon size={17} className="shrink-0 text-orange-800" aria-hidden />
          <span className="min-w-0 flex-1 font-medium">
            <span className="sr-only">Step {index + 1}. </span>
            {tool.status === "running" ? running : label}
            {repeated && (
              <span
                aria-hidden
                className="ml-1 text-xs font-normal text-secondary"
              >
                · Step {index + 1}
              </span>
            )}
          </span>
          <span
            className={`flex max-w-[45%] items-center gap-1 text-xs font-medium ${color}`}
          >
            <Status
              aria-hidden
              size={15}
              className={
                tool.status === "running"
                  ? "shrink-0 motion-safe:animate-spin"
                  : "shrink-0"
              }
            />
            {status}
          </span>
          <ChevronDown
            size={15}
            className="shrink-0 text-secondary group-open:rotate-180"
            aria-hidden
          />
        </summary>
        <p className="px-3 pb-3 text-sm text-secondary">
          {details(tool)}
          {tool.durationMs !== undefined && (
            <span className="ml-2 inline-block text-xs tabular-nums">
              {tool.durationMs < 1000
                ? Math.round(tool.durationMs) + " ms"
                : (tool.durationMs / 1000).toFixed(1) + " s"}
            </span>
          )}
        </p>
      </details>
    </li>
  );
}
export const ToolActivity = memo(function ToolActivity({
  tools,
}: {
  tools: Executions;
}) {
  if (!tools.size) return null;
  const names = new Set<string>();
  const repeated = new Set<string>();
  for (const { name } of tools.values()) {
    if (names.has(name)) repeated.add(name);
    names.add(name);
  }
  return (
    <ol
      aria-label="Genie activity"
      aria-live="polite"
      aria-relevant="additions text"
      className="my-3 divide-y divide-border rounded-xl border border-border bg-white text-sm"
    >
      {Array.from(tools, ([id, tool], index) => (
        <ToolExecutionCard
          key={id}
          tool={tool}
          index={index}
          repeated={repeated.has(tool.name)}
        />
      ))}
    </ol>
  );
});
