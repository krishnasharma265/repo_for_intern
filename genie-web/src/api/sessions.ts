import { historicalOutcome, type Executions } from "@/stores/tools";
import { canonicalName } from "@/config/toolLabels";
import { authenticated } from "@/stores/auth";
import { invalid } from "@/types/events";

export type Conversation = {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
};
export type SavedPair = {
  question: string;
  answer: string;
  tools?: Executions;
};
const root = "/genie/sessions";
export const pageSize = 20;
export function validId(id: string) {
  return /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id);
}
function path(id: string) {
  if (!validId(id)) invalid();
  return root + "/" + id;
}
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function date(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d\d-\d\dT/.test(value) ||
    !Number.isFinite(Date.parse(value))
  )
    invalid();
  return value;
}
function metadata(value: unknown, expected?: string): Conversation {
  if (!record(value)) invalid();
  const { id, title, created_at, updated_at } = value;
  if (
    typeof id !== "string" ||
    !validId(id) ||
    (expected && id !== expected) ||
    typeof title !== "string" ||
    Array.from(title).length > 255
  )
    invalid();
  return {
    id,
    title,
    created_at: date(created_at),
    updated_at: date(updated_at),
  };
}
export async function listConversations(offset: number, signal: AbortSignal) {
  if (!Number.isSafeInteger(offset) || offset < 0) invalid();
  const result = await authenticated.commerce(
    `${root}?limit=${pageSize}&offset=${offset}`,
    { signal },
  );
  if (!Array.isArray(result) || result.length > pageSize) invalid();
  return result.map((row) => metadata(row));
}
export async function getConversation(id: string, signal: AbortSignal) {
  return metadata(await authenticated.commerce(path(id), { signal }), id);
}
export async function renameConversation(
  id: string,
  title: string,
  signal: AbortSignal,
) {
  if (!title.trim() || Array.from(title).length > 255) invalid();
  return metadata(
    await authenticated.commerce(path(id), {
      method: "PATCH",
      body: { title },
      signal,
    }),
    id,
  );
}
export async function deleteConversation(id: string, signal: AbortSignal) {
  const result = await authenticated.commerce(path(id), {
    method: "DELETE",
    signal,
  });
  if (
    !record(result) ||
    result.success !== true ||
    result.message !== "Conversation deleted"
  )
    invalid();
}

// Only public text leaves this decoder. Tool results and tool-call rounds stay private.
export async function getConversationMessages(id: string, signal: AbortSignal) {
  const data = await authenticated.commerce(path(id) + "/history", { signal });
  if (
    !record(data) ||
    !Array.isArray(data.messages) ||
    typeof data.last_message_id !== "number" ||
    !Number.isSafeInteger(data.last_message_id) ||
    data.last_message_id < 0 ||
    (data.messages.length === 0) !== (data.last_message_id === 0)
  )
    invalid();
  const pairs: SavedPair[] = [];
  let current: SavedPair | undefined;
  let finished = true;
  const pending = new Map<string, string>();
  let ordinal = 0;
  for (const row of data.messages) {
    if (!record(row)) invalid();
    const { role, content, tool_calls: calls, tool_call_id: key } = row;
    if (
      (content != null && typeof content !== "string") ||
      (key != null && typeof key !== "string") ||
      (calls != null && (!Array.isArray(calls) || !calls.every(record)))
    )
      invalid();
    if (role === "tool") {
      if (typeof key !== "string" || !pending.has(key)) invalid();
      const callKey = pending.get(key)!;
      pending.delete(key);
      const execution = current?.tools?.get(callKey);
      if (execution) execution.status = historicalOutcome(content);
      continue;
    }
    if (pending.size) invalid();
    if (role === "user") {
      if (!finished || pairs.length >= 10) invalid();
      current = { question: content ?? "", answer: "" };
      pairs.push(current);
      finished = false;
    } else if (role === "assistant" && current) {
      if (calls?.length) {
        for (const call of calls) {
          if (typeof call.id !== "string" || !call.id || pending.has(call.id))
            invalid();
          const fn: unknown = call.function;
          const callKey = String(++ordinal);
          pending.set(call.id, callKey);
          if (record(fn) && typeof fn.name === "string") {
            current.tools ??= new Map();
            if (current.tools.size >= 512) invalid();
            current.tools.set(callKey, {
              name: canonicalName(fn.name),
              status: "unknown",
            });
          }
        }
        finished = false;
      } else {
        if (content) current.answer += (current.answer ? "\n\n" : "") + content;
        finished = true;
      }
    } else invalid();
  }
  if (!finished || pending.size) invalid();
  return { pairs, lastMessageId: data.last_message_id };
}
