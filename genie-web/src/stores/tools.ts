import {
  canonicalName,
  presentation,
  type ToolName,
} from "@/config/toolLabels";
import { invalid, type GenieEvent } from "@/types/events";
export type ToolStatus =
  "running" | "success" | "failed" | "interrupted" | "unknown";
export type ToolExecution = {
  name: ToolName;
  status: ToolStatus;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
};
export type Executions = Map<string, ToolExecution>;
type ToolEvent = Extract<
  GenieEvent,
  { type: "tool.started" | "tool.completed" }
>;

export function recordTool(previous: Executions, event: ToolEvent) {
  const { tool_call_id: id, tool_name } = event.data;
  const current = previous.get(id);
  if (!current && previous.size >= 512) invalid();
  const name = canonicalName(tool_name);
  const tools = new Map(previous);
  if (current && current.name !== name) {
    tools.set(id, { name: "unknown", status: "unknown" });
  } else if (event.type === "tool.started") {
    if (!current)
      tools.set(id, { name, status: "running", startedAt: event.timestamp });
  } else {
    const status = event.data.success ? "success" : "failed";
    if (!current || current.status === "running")
      tools.set(id, {
        ...current,
        name,
        status,
        completedAt: event.timestamp,
        durationMs: event.data.duration_ms,
      });
    else if (current.status !== status)
      tools.set(id, { name, status: "unknown" });
  }
  return tools;
}

export function settleTools(previous: Executions, stopped = false) {
  const tools = new Map(previous);
  for (const [id, tool] of tools) {
    if (tool.status !== "running") continue;
    const interrupted =
      stopped && tool.name !== "unknown" && !presentation(tool.name).mutation;
    tools.set(id, { ...tool, status: interrupted ? "interrupted" : "unknown" });
  }
  return tools;
}

// Genie persists the MCP envelope or an executor error, never the live timing.
export function historicalOutcome(content: unknown): ToolStatus {
  if (typeof content !== "string" || content.length > 1048576) return "unknown";
  try {
    const data: unknown = JSON.parse(content);
    if (!data || typeof data !== "object" || Array.isArray(data))
      return "unknown";
    if (
      "error" in data &&
      data.error &&
      typeof data.error === "object" &&
      "code" in data.error &&
      typeof data.error.code === "string"
    )
      return "failed";
    if (
      ("isError" in data && data.isError === true) ||
      ("is_error" in data && data.is_error === true)
    )
      return "failed";
    if ("error" in data || !("content" in data) || !Array.isArray(data.content))
      return "unknown";
    if (
      ("isError" in data && data.isError === false) ||
      ("is_error" in data && data.is_error === false)
    )
      return "success";
  } catch {
    return "unknown";
  }
  return "unknown";
}
