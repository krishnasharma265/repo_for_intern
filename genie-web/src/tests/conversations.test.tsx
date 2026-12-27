import { it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { ConversationList } from "@/components/chat/ConversationList";
import { useChat } from "@/stores/chat";
import { useAuth } from "@/stores/auth";
import * as api from "@/api/sessions";
import {
  mockLogin,
  credentials,
  reset,
  deferredResponse,
} from "./authFixtures";

const timestamp = "2026-12-25T00:00:00Z";
const session = (i: number) => ({
  id: "12345678-abcd-abcd-abcd-" + String(i).padStart(12, "0"),
  title: "Conversation " + i,
  created_at: timestamp,
  updated_at: timestamp,
});
const a = session(1),
  b = session(2);
const messages = [
  { role: "user", content: "first" },
  { role: "assistant", content: "hidden", tool_calls: [{ id: "call" }] },
  { role: "tool", tool_call_id: "call", content: "private" },
  { role: "assistant", content: "one" },
  { role: "user", content: "second" },
  { role: "assistant", content: "two" },
];
const history = { messages, last_message_id: 8 };
const chat = useChat.getState;
const signal = () => new AbortController().signal;
const mock = vi.fn<typeof fetch>();
function reply(...rows: unknown[]) {
  for (const r of rows) mock.mockResolvedValueOnce(Response.json(r));
}
beforeEach(async () => {
  mockLogin();
  await useAuth.getState().login(credentials);
  vi.stubGlobal("fetch", mock.mockReset());
});
afterEach(reset);

it("uses MCP for all session operations with authorized paths and exact bodies", async () => {
  reply(
    [a],
    a,
    history,
    { ...a, title: "Renamed" },
    { success: true, message: "Conversation deleted" },
  );
  const s = signal();
  await api.listConversations(20, s);
  await api.getConversation(a.id, s);
  const result = await api.getConversationMessages(a.id, s);
  expect(result.pairs).toEqual([
    { question: "first", answer: "one" },
    { question: "second", answer: "two" },
  ]);
  await api.renameConversation(a.id, "Renamed", s);
  await api.deleteConversation(a.id, s);
  const root = "/api/commerce/genie/sessions";
  expect(mock.mock.calls.map(([url, opts]) => [url, opts?.method])).toEqual([
    [root + "?limit=20&offset=20", "GET"],
    [root + "/" + a.id, "GET"],
    [root + "/" + a.id + "/history", "GET"],
    [root + "/" + a.id, "PATCH"],
    [root + "/" + a.id, "DELETE"],
  ]);
  for (const [, opts] of mock.mock.calls)
    expect(new Headers(opts?.headers).get("Authorization")).toBe(
      "Bearer " + useAuth.getState().session?.mcp?.value,
    );
  expect(mock.mock.calls[3]?.[1]?.body).toBe('{"title":"Renamed"}');
});
it.each([
  null,
  { messages: [], last_message_id: 1 },
  { messages: [messages[0]], last_message_id: 1 },
  { messages: [messages[2]], last_message_id: 2 },
  { messages: Array(11).fill(messages).flat(), last_message_id: 66 },
])("rejects malformed history %#", async (row) => {
  reply(row);
  await expect(
    api.getConversationMessages(a.id, signal()),
  ).rejects.toMatchObject({ kind: "invalid-response" });
});
it("rejects mismatched metadata and malformed pages", async () => {
  reply(b, [{ ...b, updated_at: "invalid" }]);
  await expect(api.getConversation(a.id, signal())).rejects.toThrow();
  await expect(api.listConversations(0, signal())).rejects.toThrow();
});
it("validates input before a request", async () => {
  await chat().open("../private");
  expect(chat().historyStatus).toBe("missing");
  for (const title of ["  ", "x".repeat(256)])
    await expect(
      api.renameConversation(a.id, title, signal()),
    ).rejects.toThrow();
  expect(mock).not.toHaveBeenCalled();
});
it("deduplicates pages and ignores double requests", async () => {
  const rows = Array.from({ length: 20 }, (_, i) => session(i));
  reply(rows, [rows[19], session(20)]);
  await chat().loadList();
  await Promise.all([chat().loadList(true), chat().loadList(true)]);
  expect(chat().sessions).toEqual([...rows, session(20)]);
  expect(chat().more).toBe(false);
  expect(mock).toHaveBeenCalledTimes(2);
});
it("restores drafts, cancels delayed reads and preserves server order", async () => {
  chat().edit("unsent");
  const slow = deferredResponse();
  mock.mockReturnValueOnce(slow.promise);
  reply(history, b, history, a, history, b, history);
  const old = chat().open(a.id);
  await chat().open(b.id);
  expect(mock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
  slow.resolve(Response.json(a));
  await old;
  expect(chat().metadata).toEqual(b);
  chat().edit("B draft");
  const next = chat().open(a.id);
  expect(chat().turns).toEqual([]);
  await next;
  expect(chat().draft).toBe("");
  expect(chat().turns.map((t) => t.assistant.content)).toEqual(["one", "two"]);
  await chat().open(b.id);
  expect(chat().draft).toBe("B draft");
  chat().newChat();
  expect(chat().draft).toBe("unsent");
  expect(chat().turns).toEqual([]);
});
it("preserves empty sessions and hides inaccessible metadata", async () => {
  reply(a, { messages: [], last_message_id: 0 });
  await chat().open(a.id);
  expect(chat().historyStatus).toBe("ready");
  expect(chat().turns).toEqual([]);
  mock.mockResolvedValueOnce(Response.json({}, { status: 404 }));
  reply(history);
  await chat().open(b.id);
  expect(chat().historyStatus).toBe("missing");
  expect(chat().metadata).toBeUndefined();
});
it("keeps failed mutations visible, never retries or sends two writes", async () => {
  reply([a]);
  await chat().loadList();
  mock.mockRejectedValueOnce(new Error("private"));
  const pending = chat().mutate(a.id);
  expect(await chat().mutate(a.id)).toBe(false);
  expect(await pending).toBe(false);
  expect(mock).toHaveBeenCalledTimes(2);
  expect(chat().sessions).toEqual([a]);
});
it("clears pending reads, drafts and metadata across identities", async () => {
  reply(a, history);
  await chat().open(a.id);
  chat().edit("private");
  chat().newChat();
  const delayed = deferredResponse();
  mock.mockReturnValueOnce(delayed.promise);
  const task = chat().loadList();
  useAuth.getState().logout();
  delayed.resolve(Response.json([a]));
  await task;
  expect(chat().sessions).toEqual([]);
  expect(chat().turns).toEqual([]);
  const second = { id: b.id, email: "second@example.com", name: "Other" };
  mockLogin(second);
  await useAuth.getState().login({ ...credentials, email: second.email });
  vi.stubGlobal("fetch", mock);
  mock.mockResolvedValueOnce(Response.json({}, { status: 404 }));
  reply(history);
  await chat().open(a.id);
  expect(chat().draft).toBe("");
  expect(chat().turns).toEqual([]);
});
it("displays loading, retry, empty and active rows with long accessible titles", async () => {
  render(
    <MemoryRouter initialEntries={["/chat/" + a.id]}>
      <ConversationList />
    </MemoryRouter>,
  );
  const deferred = deferredResponse();
  mock.mockReturnValueOnce(deferred.promise);
  act(() => {
    void chat().loadList();
  });
  expect(screen.getByText("Loading conversations")).toBeInTheDocument();
  deferred.resolve(Response.json({}, { status: 503 }));
  reply([]);
  fireEvent.click(await screen.findByText("Retry history"));
  expect(await screen.findByText(/No conversations/)).toBeVisible();
  const title = "x".repeat(255);
  reply([
    { ...a, title },
    { ...b, title: "" },
  ]);
  await act(() => chat().loadList());
  expect(screen.getByRole("link", { name: title })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(
    screen.getByRole("button", { name: "Actions for " + title }),
  ).toBeEnabled();
  expect(screen.getByText("Untitled conversation")).toBeVisible();
});

it("retains the current page on failure and retries the correct offset", async () => {
  const rows = Array.from({ length: 20 }, (_, i) => session(i));
  reply(rows);
  await chat().loadList();
  mock.mockRejectedValueOnce(new Error("network"));
  await chat().loadList(true);
  expect(chat().sessions).toEqual(rows);
  expect(chat().retryMore).toBe(true);
  reply([]);
  await chat().loadList(chat().retryMore);
  expect(mock.mock.calls[2]?.[0]).toContain("offset=20");
  expect(chat().more).toBe(false);
});
it("resolves a matching partial from saved history without duplicating the reply", async () => {
  reply(a, { messages: [], last_message_id: 0 });
  await chat().open(a.id);
  useChat.setState({
    turns: [
      {
        id: 1,
        phase: "stopped",
        iteration: 1,
        persistence: "unknown",
        tools: new Map(),
        notices: [],
        user: { role: "user", content: "first" },
        assistant: { role: "assistant", content: "on" },
      },
    ],
  });
  chat().newChat();
  reply(a, history);
  await chat().open(a.id);
  expect(chat().turns.map((t) => t.assistant.content)).toEqual(["one", "two"]);
});

it("pairs saved calls by ID in declaration order and drops raw arguments, results and private content", async () => {
  const call = (id: string, name: string) => ({
    id,
    type: "function",
    function: { name, arguments: "sensitive" },
  });
  const result = (id: string, body: unknown) => ({
    role: "tool",
    tool_call_id: id,
    content: JSON.stringify(body),
  });
  reply(a, {
    messages: [
      messages[0],
      {
        role: "assistant",
        content: "sensitive",
        tool_calls: [
          call("a", "search_dishes"),
          call("b", "get_cart"),
          call("c", "sensitive"),
          call("d", "get_dish"),
        ],
      },
      result("b", {
        error: { code: "INVALID_TOOL_ARGUMENTS", message: "sensitive" },
      }),
      result("c", { content: [] }),
      result("d", { isError: true, content: [] }),
      result("a", { isError: false, content: [{ text: "sensitive" }] }),
      messages[3],
    ],
    last_message_id: 8,
  });
  await chat().open(a.id);
  const tools = [...chat().turns[0]!.tools.values()];
  expect(tools.map((t) => [t.name, t.status])).toEqual([
    ["search_dishes", "success"],
    ["get_cart", "failed"],
    ["unknown", "unknown"],
    ["get_dish", "failed"],
  ]);
  expect(JSON.stringify(tools)).not.toContain("sensitive");
  expect(chat().turns[0]?.assistant.content).toBe("one");
});

it("shows history permission errors without clearing the signed-in account", async () => {
  mock.mockResolvedValueOnce(Response.json({}, { status: 403 }));
  await chat().loadList();
  render(
    <MemoryRouter>
      <ConversationList />
    </MemoryRouter>,
  );
  expect(screen.getByRole("alert")).toHaveTextContent(/permission/);
  expect(useAuth.getState().session?.mcp).toBeTruthy();
});
