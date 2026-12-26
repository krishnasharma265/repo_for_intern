import { checkoutData } from "./checkoutFixtures";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SSEParser } from "@/api/sse";
import { streamChat } from "@/api/genie";
import { decodeEvent } from "@/types/events";
import { useCart } from "@/stores/cart";
import { useChat } from "@/stores/chat";
import { useAuth } from "@/stores/auth";
import {
  user,
  credentials,
  mockLogin,
  reset,
  deferredResponse,
} from "./authFixtures";

const bytes = (text: string) => new TextEncoder().encode(text);
const frame = (name: string, data: object) =>
  `event: ${name}\ndata: ${JSON.stringify({ timestamp: "2026-12-25T12:00:00Z", ...data })}\n\n`;
const session = { session_id: user.id };
const execution = { execution_id: "run" };
const start =
  frame("session.ready", session) + frame("agent.started", execution);
const delta = frame("response.delta", { iteration: 1, content: "Hi" });
const final = frame("response.completed", { content: "Hi there" });
const end = (status = "completed", memory_saved = true) =>
  frame("agent.completed", {
    ...session,
    ...execution,
    status,
    memory_saved,
    iterations: 1,
  });
const response = (body: string | ReadableStream<Uint8Array>) =>
  new Response(body, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8" },
  });
const chat = useChat.getState;
const last = () => chat().turns.at(-1);
beforeEach(async () => {
  mockLogin();
  await useAuth.getState().login(credentials);
});
afterEach(reset);

it("accepts every byte split including CRLF, multiline JSON, comments, unknown fields and adjacent frames", () => {
  const data = bytes(
    ': heartbeat\r\n\r\nevent: answer\r\nid: 1\r\ndata: {\r\ndata: "price":"₹"}\r\n\r\nevent:b\ndata:42\n\n',
  );
  for (let i = 0; i <= data.length; i++) {
    const parser = new SSEParser();
    const emit = vi.fn();
    parser.feed(data.slice(0, i), emit);
    parser.feed(data.slice(i), emit);
    parser.finish();
    expect(emit.mock.calls).toEqual([
      ["answer", { price: "₹" }],
      ["b", 42],
    ]);
  }
});
it.each([
  "data: {\n\n",
  "data: {}\n",
  "event: a",
  "x".repeat(100),
  "data:1\n".repeat(10),
])("rejects bad or oversized frames %#", (text) => {
  const parser = new SSEParser(32);
  expect(() => {
    parser.feed(bytes(text), vi.fn());
    parser.finish();
  }).toThrow();
});
it("ignores future names and rejects invalid nested data", () => {
  expect(decodeEvent("constructor", {})).toBeUndefined();
  for (const name of [
    "cart.updated",
    "agent.completed",
    "checkout.prepared",
    "tool.completed",
    "response.delta",
    "session.ready",
  ])
    expect(() =>
      decodeEvent(name, {
        timestamp: new Date().toISOString(),
        source: "add_cart_item",
        success: true,
        refresh_required: false,
        cart: {},
        content: 42,
      }),
    ).toThrow();
});
function setup(r: Response) {
  const mock = vi.fn().mockResolvedValueOnce(r);
  vi.stubGlobal("fetch", mock);
  chat().edit("Hello");
  return mock;
}
function open() {
  let control!: ReadableStreamDefaultController<Uint8Array>;
  const cancel = vi.fn();
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      control = c;
    },
    cancel,
  });
  const mock = setup(response(stream));
  return {
    write: (value: string) => control.enqueue(bytes(value)),
    mock,
    stream,
    cancel,
  };
}
it("posts MCP JSON once, delivers deltas and replaces with final content before reusing the session", async () => {
  const { mock, stream, write, cancel } = open();
  const task = chat().send();
  await chat().send();
  expect(mock).toHaveBeenCalledOnce();
  const [url, options] = mock.mock.calls[0]!;
  expect(url).toBe("/api/genie/chat/stream");
  expect(options.method).toBe("POST");
  expect(options.headers.get("Authorization")).toBe(
    "Bearer " + useAuth.getState().session?.mcp?.value,
  );
  expect(options.headers.get("Accept")).toBe("text/event-stream");
  expect(options.headers.get("Content-Type")).toBe("application/json");
  expect(JSON.parse(options.body)).toEqual({ message: "Hello" });
  write("event: future.signal\ndata: opaque\n\n" + start + delta);
  await vi.waitFor(() => expect(last()?.assistant.content).toBe("Hi"));
  expect(chat().sessionId).toBe(user.id);
  write(
    frame("response.delta", { iteration: 1, content: " there" }) +
      final +
      frame("memory.saved", session) +
      end(),
  );
  await task;
  expect(last()?.assistant.content).toBe("Hi there");
  expect(last()?.phase).toBe("completed");
  expect(cancel).toHaveBeenCalledOnce();
  expect(stream.locked).toBe(false);
  mock.mockResolvedValueOnce(response(start + final + end()));
  chat().edit("Next");
  await chat().send();
  expect(JSON.parse(mock.mock.calls[1]![1].body)).toEqual({
    ...session,
    message: "Next",
  });
});
it("handles intermediate rounds, tools, mutations and failed persistence without exposing backend messages", async () => {
  const tool = { tool_name: "add_cart_item", tool_call_id: "a" };
  const item = {
    dish_id: "a",
    name: "test",
    quantity: 1,
    unit_price: "1.00",
    total_price: "1.00",
  };
  const summary = {
    items: [item],
    subtotal: "1.00",
    restaurant_id: "1",
    budget_exceeded: false,
  };
  setup(
    response(
      start +
        frame("agent.thinking", { iteration: 1, message: "internal" }) +
        delta +
        frame("response.intermediate", { iteration: 1 }) +
        frame("tool.started", tool) +
        frame("checkout.invalidated", {
          reason: "cart_mutation_attempted",
          message: "internal",
          source: tool.tool_name,
        }) +
        frame("tool.completed", { ...tool, success: true, duration_ms: 1 }) +
        frame("cart.updated", {
          source: tool.tool_name,
          success: true,
          refresh_required: false,
          cart: {
            ...summary,
            id: user.id,
            user_id: user.id,
            version: 1,
            authorized_budget: null,
            total_items: 1,
            items: [{ ...item, id: user.id }],
          },
        }) +
        frame("checkout.prepared", {
          ...summary,
          cart_id: user.id,
          cart_version: 1,
          total_amount: "1.00",
          snapshot_hash: "a".repeat(64),
          delivery_address: "internal",
          requires_confirmation: true,
          requires_extra_confirmation: false,
        }) +
        frame("checkout.error", { message: "internal" }) +
        final +
        frame("agent.error", { message: "internal" }) +
        end("completed", false),
    ),
  );
  await chat().send();
  expect(last()?.persistence).toBe("unsaved");
  expect(last()?.tools.get("a")?.status).toBe("success");
  expect(last()?.notices).toHaveLength(4);
  expect(last()?.commerce).toEqual([
    { type: "checkout.invalidated", source: "add_cart_item" },
    {
      type: "cart.updated",
      source: "add_cart_item",
      success: true,
      refreshRequired: false,
      version: 1,
    },
    { type: "checkout.prepared", cartVersion: 1 },
    { type: "checkout.error" },
  ]);
  expect(JSON.stringify(last())).not.toContain("internal");
  expect(last()?.error).toContain("wasn’t saved");
});
it.each([403, 404, 422, 503, 401])(
  "normalizes %i with no retries",
  async (status) => {
    const mock = setup(Response.json({ detail: "private" }, { status }));
    await chat().send();
    expect(mock.mock.calls.map((c) => c[0])).toEqual(
      status === 401
        ? ["/api/genie/chat/stream", "/api/commerce/cart"]
        : ["/api/genie/chat/stream"],
    );
    expect(JSON.stringify(last())).not.toContain("private");
    expect(!!useAuth.getState().session?.mcp).toBe(status !== 401);
    if (status === 401) expect(chat().draft).toBe("Hello");
  },
);
it.each([
  start + delta,
  start + frame("agent.error", { message: "private" }),
  start + end("failed", false),
  start + final + end("iteration_limit", false),
  start + final + end().replace("run", "other"),
  start +
    frame("memory.saved", { session_id: user.id.replace("1111", "2222") }),
  "data: broken\n\n",
])("fails safely on invalid or failed stream %#", async (body) => {
  setup(response(body));
  await chat().send();
  expect(last()?.phase).toBe("failed");
  expect(chat().active).toBeUndefined();
});
it("distinguishes network and MIME errors", async () => {
  setup(new Response("html")).mockRejectedValueOnce(new Error("private"));
  for (const kind of ["invalid-response", "network"])
    await expect(
      streamChat({ message: "x" }, new AbortController().signal, vi.fn()),
    ).rejects.toMatchObject({ kind });
});
it("aborts, releases the reader and isolates the next turn", async () => {
  const { write, stream, cancel } = open();
  const task = chat().send();
  write(start + delta);
  await vi.waitFor(() => expect(last()?.phase).toBe("generating"));
  chat().stop();
  setup(response(start + final + end()));
  await chat().send();
  await task;
  expect(chat().turns[0]).toMatchObject({
    phase: "stopped",
    assistant: { content: "Hi" },
  });
  expect(last()?.phase).toBe("completed");
  expect(stream.locked).toBe(false);
  expect(cancel).toHaveBeenCalled();
});
it("invalidates a delayed response across account reset", async () => {
  let resolve!: (r: Response) => void;
  vi.stubGlobal(
    "fetch",
    () =>
      new Promise<Response>((r) => {
        resolve = r;
      }),
  );
  chat().edit("private");
  const pending = chat().send();
  useAuth.getState().logout();
  mockLogin({ ...user, email: "second@example.com", name: "Second" });
  await useAuth
    .getState()
    .login({ ...credentials, email: "second@example.com" });
  resolve(response(start + final + end()));
  await pending;
  expect(chat()).toMatchObject({ turns: [], draft: "", sessionId: undefined });
});
it("expires idle readers and releases timers", async () => {
  vi.useFakeTimers();
  const { stream } = open();
  const task = chat().send();
  await vi.advanceTimersByTimeAsync(75001);
  await task;
  expect(last()?.phase).toBe("failed");
  expect(stream.locked).toBe(false);
  await vi.advanceTimersByTimeAsync(1501);
  expect(vi.getTimerCount()).toBe(0);
});

const toolFrame = (id: string, name = "search_dishes", success?: boolean) => {
  const fields = { tool_call_id: id, tool_name: name };
  return success === undefined
    ? frame("tool.started", fields)
    : frame("tool.completed", { ...fields, success, duration_ms: 34 });
};
it("correlates overlapping calls by ID, tolerates duplicate starts and results, and settles orphans", async () => {
  const { write } = open();
  const pending = chat().send();
  write(
    start + toolFrame("1") + toolFrame("1") + toolFrame("2") + toolFrame("3"),
  );
  await vi.waitFor(() => expect(last()?.tools.size).toBe(3));
  expect(last()?.executionId).toBe("run");
  expect(last()?.phase).toBe("operating");
  write(
    toolFrame("2", undefined, false) +
      toolFrame("2", undefined, false) +
      toolFrame("2") +
      toolFrame("1", undefined, true) +
      toolFrame("4", "get_cart", true) +
      final +
      end(),
  );
  await pending;
  expect([...last()!.tools.values()].map((t) => t.status)).toEqual([
    "success",
    "failed",
    "unknown",
    "success",
  ]);
  expect(last()?.tools.get("1")?.durationMs).toBe(34);
});
it("keeps confirmed operations and ends unresolved calls on agent failure", async () => {
  setup(
    response(
      start +
        toolFrame("a") +
        toolFrame("a", undefined, true) +
        toolFrame("b") +
        frame("agent.error", { message: "secret" }) +
        toolFrame("b", undefined, true) +
        end("failed", false),
    ),
  );
  await chat().send();
  expect(last()?.tools.get("a")?.status).toBe("success");
  expect(last()?.tools.get("b")?.status).toBe("unknown");
  expect(last()?.error).not.toContain("secret");
});
it("marks conflicting completion data unknown", async () => {
  setup(
    response(
      start +
        toolFrame("a") +
        toolFrame("a", undefined, true) +
        toolFrame("a", undefined, false) +
        toolFrame("b") +
        toolFrame("b", "get_cart", true) +
        final +
        end(),
    ),
  );
  await chat().send();
  expect([...last()!.tools.values()].map((t) => t.status)).toEqual([
    "unknown",
    "unknown",
  ]);
});
it("stops observation without claiming rollback and isolates tools across switches and logout", async () => {
  const { write } = open();
  const task = chat().send();
  write(
    start +
      toolFrame("1") +
      toolFrame("1", undefined, true) +
      toolFrame("2", "clear_cart") +
      toolFrame("3") +
      toolFrame("4", "private-name"),
  );
  await vi.waitFor(() => expect(last()?.tools.size).toBe(4));
  chat().stop();
  await task;
  expect([...last()!.tools.values()].map((t) => t.status)).toEqual([
    "success",
    "unknown",
    "interrupted",
    "unknown",
  ]);
  expect(last()?.tools.get("4")?.name).toBe("unknown");
  chat().newChat();
  expect(chat().turns).toEqual([]);
  useAuth.getState().logout();
  expect(chat().turns).toEqual([]);
});
it("ignores tool events from a superseded response", async () => {
  const slow = deferredResponse();
  vi.stubGlobal("fetch", vi.fn().mockReturnValueOnce(slow.promise));
  chat().edit("First");
  const pending = chat().send();
  chat().newChat();
  setup(response(start + final + end()));
  await chat().send();
  slow.resolve(response(start + toolFrame("late") + final + end()));
  await pending;
  expect(last()?.tools.size).toBe(0);
});
it("removes active tool state on logout before signing in as someone else", async () => {
  const { write } = open();
  const task = chat().send();
  write(start + toolFrame("owned"));
  await vi.waitFor(() => expect(last()?.tools.size).toBe(1));
  useAuth.getState().logout();
  await task;
  const other = {
    ...user,
    id: user.id.replace("1111", "9999"),
    email: "another@example.com",
  };
  mockLogin(other);
  await useAuth.getState().login({ ...credentials, email: other.email });
  expect(chat().sessionId).toBeUndefined();
  expect(chat().turns).toEqual([]);
});

it("preserves blank lines split between streamed recommendation fragments", async () => {
  const { write } = open();
  const task = chat().send();
  const parts = [
    "**1. Bhel Puri**\n",
    "\nRestaurant: Dosa Cafe 8\n",
    "\n| Dish | Price |\n",
    "| --- | --- |\n",
    "| Bhel Puri | ₹120 |",
  ];
  const content = parts.join("");
  write(
    start +
      parts
        .map((content) => frame("response.delta", { iteration: 1, content }))
        .join(""),
  );
  await vi.waitFor(() => expect(last()?.assistant.content).toBe(content));
  write(
    frame("response.completed", { content }) +
      frame("memory.saved", session) +
      end(),
  );
  await task;
  expect(useCart.getState().genie).toBe(false);
  expect(useCart.getState().uncertain).toBe(false);
  expect(last()?.assistant.content).toBe(content);
});

it("keeps the saved delivery city distinct from a temporary restaurant search", async () => {
  useAuth.setState({
    profile: checkoutData(user.id).profile,
    profileState: "ready",
  });
  const tool = { tool_name: "search_dishes", tool_call_id: "search" };
  setup(
    response(
      start +
        frame("tool.started", tool) +
        frame("tool.completed", { ...tool, success: true, duration_ms: 4 }) +
        frame("response.completed", { content: "Mumbai options" }) +
        end(),
    ),
  );
  await chat().send();
  expect(last()?.notices.join(" ")).toContain("Saved delivery city: Pune");
  expect(useAuth.getState().profile?.city).toBe("Pune");
});

it("releases the composer after definitive rejection without a conflicting cart notice", async () => {
  const source = "add_cart_item";
  const content = "Choose a supported city.";
  setup(
    response(
      start +
        toolFrame("a", source) +
        frame("checkout.invalidated", {
          source,
          reason: "cart_mutation_attempted",
          message: "Review checkout",
        }) +
        toolFrame("a", source, false) +
        frame("cart.updated", {
          source,
          success: false,
          refresh_required: true,
          outcome: "rejected",
        }) +
        frame("response.completed", { content }) +
        frame("agent.completed", {
          ...session,
          ...execution,
          status: "failed",
          memory_saved: false,
          iterations: 1,
          failure_kind: "rejected",
        }),
    ),
  );
  await chat().send();
  expect(chat().active).toBeUndefined();
  expect(useCart.getState().genie).toBe(false);
  expect(useCart.getState().uncertain).toBe(false);
  expect(last()?.assistant.content).toBe(content);
  expect(last()?.phase).toBe("failed");
  expect(last()?.tools.get("a")?.status).toBe("failed");
  expect(last()?.notices).toEqual([]);
  setup(response(start + final + end()));
  await chat().send();
  expect(last()?.phase).toBe("completed");
});
