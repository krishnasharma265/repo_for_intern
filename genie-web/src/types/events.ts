import { ApiError } from "@/api/http";

export type ConversationId = string;
export type ChatRequest = {
  message: string;
  session_id?: ConversationId | null;
};

export function invalid(): never {
  throw new ApiError("invalid-response");
}
type Decoder<T> = (input: unknown) => T;
function object(input: unknown): input is Record<string, unknown> {
  return !!input && typeof input === "object" && !Array.isArray(input);
}
// Project only declared fields. Infer the wire types from the same checks.
export function shape<T extends Record<string, Decoder<unknown>>>(fields: T) {
  return (input: unknown) => {
    if (!object(input)) return invalid();
    const parsed: Record<string, unknown> = {};
    for (const [key, decode] of Object.entries(fields))
      parsed[key] = decode(input[key]);
    return parsed as { [K in keyof T]: ReturnType<T[K]> };
  };
}
export function text(x: unknown) {
  return typeof x === "string" ? x : invalid();
}
export function bool(x: unknown) {
  return typeof x === "boolean" ? x : invalid();
}
export function count(x: unknown) {
  return typeof x === "number" && Number.isSafeInteger(x) && x >= 0
    ? x
    : invalid();
}
export function positive(x: unknown) {
  return count(x) || invalid();
}
export function uuid(x: unknown) {
  return /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(text(x))
    ? text(x)
    : invalid();
}
function money(x: unknown) {
  return /^-?\d+(?:\.\d+)?$/.test(text(x)) ? text(x) : invalid();
}
export function list<T>(decode: Decoder<T>) {
  return (x: unknown): T[] => (Array.isArray(x) ? x.map(decode) : invalid());
}
const item = {
  dish_id: text,
  name: text,
  quantity: positive,
  unit_price: money,
  total_price: money,
};
const summary = { subtotal: money, budget_exceeded: bool };
export const decodeCart = shape({
  ...summary,
  id: uuid,
  user_id: uuid,
  restaurant_id: (x) => (x === null ? null : text(x)),
  version: positive,
  authorized_budget: (x) => (x === null ? null : money(x)),
  items: list(shape({ ...item, id: uuid })),
  total_items: count,
});
function update(input: unknown) {
  const data = shape({ source: text, success: bool, refresh_required: bool })(
    input,
  );
  if (data.refresh_required)
    return { ...data, refresh_required: true as const };
  if (!data.success) return invalid();
  return {
    ...data,
    success: true as const,
    refresh_required: false as const,
    ...shape({ cart: decodeCart })(input),
  };
}
function identifier(input: unknown) {
  const value = text(input);
  return value.trim() && value.length <= 255 ? value : invalid();
}
const tool = { tool_call_id: identifier, tool_name: identifier };
const session = { session_id: uuid };
const execution = { execution_id: text };
const round = { iteration: positive };
const error = shape({ message: text });
const schemas = {
  "session.ready": shape(session),
  "agent.started": shape(execution),
  "agent.thinking": shape({ ...round, message: text }),
  "response.delta": shape({ ...round, content: text }),
  "response.intermediate": shape(round),
  "response.completed": shape({ content: text }),
  "tool.started": shape(tool),
  "tool.completed": shape({
    ...tool,
    success: bool,
    duration_ms: (x) =>
      typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : invalid(),
  }),
  "cart.updated": update,
  "checkout.invalidated": shape({
    reason: (x): "cart_mutation_attempted" =>
      x === "cart_mutation_attempted" ? x : invalid(),
    source: text,
    message: text,
  }),
  "checkout.prepared": shape({
    ...summary,
    cart_id: uuid,
    cart_version: positive,
    restaurant_id: text,
    items: list(shape(item)),
    total_amount: (x) =>
      !money(x).startsWith("-") && /[1-9]/.test(money(x))
        ? money(x)
        : invalid(),
    snapshot_hash: (x) =>
      /^[a-f0-9]{64}$/.test(text(x)) ? text(x) : invalid(),
    delivery_address: text,
    requires_extra_confirmation: bool,
    requires_confirmation: (x): true => (x === true ? x : invalid()),
  }),
  "checkout.error": error,
  "memory.saved": shape(session),
  "agent.error": error,
  "agent.completed": shape({
    ...session,
    ...execution,
    status: (x): "failed" | "completed" | "iteration_limit" =>
      x === "failed" || x === "completed" || x === "iteration_limit"
        ? x
        : invalid(),
    iterations: count,
    memory_saved: bool,
  }),
};
type Name = keyof typeof schemas;
export type GenieEvent = {
  [K in Name]: {
    type: K;
    timestamp: string;
    data: ReturnType<(typeof schemas)[K]>;
  };
}[Name];
export function knownEvent(name: string): name is Name {
  return Object.hasOwn(schemas, name);
}
export function decodeEvent(
  name: string,
  input: unknown,
): GenieEvent | undefined {
  if (!knownEvent(name)) return;
  const type = name;
  const { timestamp } = shape({ timestamp: text })(input);
  if (
    !/^\d{4}-\d{2}-\d{2}T/.test(timestamp) ||
    !Number.isFinite(Date.parse(timestamp))
  )
    return invalid();
  // The selected decoder supplies the payload corresponding to this discriminant.
  return { type, timestamp, data: schemas[type](input) } as GenieEvent;
}
