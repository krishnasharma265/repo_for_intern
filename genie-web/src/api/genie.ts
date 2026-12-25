import { authenticated } from "@/stores/auth";
import { ApiError } from "./http";
import { SSEParser } from "./sse";
import {
  decodeEvent,
  knownEvent,
  invalid,
  type ChatRequest,
  type GenieEvent,
} from "@/types/events";

export async function streamChat(
  body: ChatRequest,
  signal: AbortSignal,
  receive: (event: GenieEvent) => void,
) {
  const idle = new AbortController();
  const combined = AbortSignal.any([signal, idle.signal]);
  let timer: ReturnType<typeof setTimeout>;
  function refresh() {
    clearTimeout(timer);
    timer = setTimeout(() => idle.abort(), 75000);
  }
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  const cancel = () => {
    void reader?.cancel().catch(() => {});
  };
  let session: string | undefined;
  let execution: string | undefined;
  let done = false;
  let final = false;
  function handle(name: string, input: unknown) {
    if (done || combined.aborted) return;
    if (!name) invalid();
    const e = decodeEvent(name, input);
    if (!e) return;
    if (!session && e.type !== "session.ready") invalid();
    const expected = session ?? body.session_id;
    if (expected && "session_id" in e.data && e.data.session_id !== expected)
      invalid();
    if (
      !execution &&
      e.type !== "session.ready" &&
      e.type !== "agent.started" &&
      e.type !== "agent.error"
    )
      invalid();
    if (e.type === "memory.saved" && !final) invalid();
    if (e.type === "session.ready") {
      if (session) invalid();
      session = e.data.session_id;
    } else if (e.type === "agent.started") {
      if (execution || !e.data.execution_id) invalid();
      execution = e.data.execution_id;
    } else if (e.type === "agent.completed") {
      if (
        !execution ||
        e.data.execution_id !== execution ||
        (!final && e.data.status !== "failed")
      )
        invalid();
      done = true;
    } else if (e.type === "response.completed") {
      if (final) invalid();
      final = true;
    } else if (final && !["agent.error", "memory.saved"].includes(e.type))
      invalid();
    receive(e);
  }
  refresh();
  try {
    const stream = await authenticated.stream("/chat/stream", {
      method: "POST",
      body,
      signal: combined,
    });
    reader = stream.getReader();
    combined.addEventListener("abort", cancel);
    const parser = new SSEParser(
      undefined,
      (name) => !name || knownEvent(name),
    );
    while (!done) {
      combined.throwIfAborted();
      const part = await reader.read();
      if (part.done) {
        parser.finish();
        invalid();
      }
      refresh();
      try {
        parser.feed(part.value, handle);
      } catch {
        invalid();
      }
    }
  } catch (error) {
    if (signal.aborted) throw new ApiError("cancelled");
    if (idle.signal.aborted) throw new ApiError("network");
    if (error instanceof ApiError) throw error;
    throw new ApiError("network");
  } finally {
    clearTimeout(timer!);
    combined.removeEventListener("abort", cancel);
    cancel();
    reader?.releaseLock();
  }
}
