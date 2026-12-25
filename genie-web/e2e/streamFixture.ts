import type { Page } from "@playwright/test";
import { now } from "./authFixture";
declare global {
  interface Window {
    pushFrame: (data: string) => void;
    chatBodies: unknown[];
  }
}
export const session_id = "ccdd1111-2222-4333-8444-555555555555";
const execution_id = "test";
export const frame = (event: string, data: object) =>
  `event: ${event}\r\ndata: ${JSON.stringify({ timestamp: new Date(now).toISOString(), ...data })}\r\n\r\n`;
export const start =
  frame("session.ready", { session_id }) +
  frame("agent.started", { execution_id });
export const delta = (content: string) =>
  frame("response.delta", { iteration: 1, content });
export const finish = (content: string) =>
  frame("response.completed", { content }) +
  frame("memory.saved", { session_id }) +
  frame("agent.completed", {
    execution_id,
    session_id,
    iterations: 1,
    status: "completed",
    memory_saved: true,
  });

export async function controlledStream(page: Page) {
  await page.addInitScript(() => {
    const original = window.fetch;
    window.chatBodies = [];
    window.fetch = async (url, init) => {
      if (url !== "/api/genie/chat/stream") return original(url, init);
      window.chatBodies.push(JSON.parse(String(init?.body)));
      const body = new ReadableStream({
        start(controller) {
          window.pushFrame = (data) =>
            controller.enqueue(new TextEncoder().encode(data));
        },
      });
      return new Response(body, {
        headers: { "Content-Type": "text/event-stream" },
      });
    };
  });
}
