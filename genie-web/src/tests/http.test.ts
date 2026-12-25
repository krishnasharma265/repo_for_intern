import { afterEach, expect, it, vi } from "vitest";
import { commerce, genie } from "@/api/http";

function mockFetch() {
  const mock = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", mock);
  return mock;
}
afterEach(() => {
  vi.unstubAllGlobals();
});

it("constructs same-origin JSON requests and scopes authorization to one call", async () => {
  const mock = mockFetch()
    .mockResolvedValueOnce(Response.json({ ok: true }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  await expect(
    commerce.json("/example/?x=1", {
      method: "PATCH",
      token: "test",
      body: { count: 2 },
    }),
  ).resolves.toEqual({ ok: true });
  const [url, options] = mock.mock.calls[0]!;
  expect(url).toBe("/api/commerce/example/?x=1");
  expect(options).toMatchObject({
    method: "PATCH",
    body: '{"count":2}',
    redirect: "error",
  });
  expect(new Headers(options?.headers).get("Authorization")).toBe(
    "Bearer test",
  );
  expect(new Headers(options?.headers).get("Content-Type")).toBe(
    "application/json",
  );
  await expect(genie.json("/example")).resolves.toBeUndefined();
  expect(mock.mock.calls[1]?.[0]).toBe("/api/genie/example");
  expect(
    new Headers(mock.mock.calls[1]?.[1]?.headers).has("Authorization"),
  ).toBe(false);
});
it.each([
  "https://outside.invalid",
  "//outside.invalid",
  "/../other",
  "/%2e%2e/other",
])("rejects %s before dispatch", async (path) => {
  const mock = mockFetch();
  await expect(commerce.json(path)).rejects.toThrow(TypeError);
  expect(mock).not.toHaveBeenCalled();
});
it("retains structured HTTP detail and status for non-JSON failures", async () => {
  mockFetch()
    .mockResolvedValueOnce(
      Response.json({ detail: { message: "Conflict" } }, { status: 409 }),
    )
    .mockResolvedValueOnce(new Response("Gateway error", { status: 502 }));
  await expect(commerce.json("/example")).rejects.toMatchObject({
    kind: "http",
    status: 409,
    detail: { message: "Conflict" },
  });
  await expect(genie.json("/example")).rejects.toMatchObject({
    kind: "http",
    status: 502,
  });
});
it("does not retry failed writes", async () => {
  const mock = mockFetch().mockRejectedValue(new TypeError());
  await expect(
    commerce.json("/example", { method: "POST" }),
  ).rejects.toMatchObject({ kind: "network" });
  expect(mock).toHaveBeenCalledTimes(1);
});
it("forwards cancellation", async () => {
  const controller = new AbortController();
  const mock = mockFetch().mockImplementation(async (_, init) => {
    init?.signal?.throwIfAborted();
    return Response.json({});
  });
  controller.abort();
  await expect(
    genie.json("/example", { signal: controller.signal }),
  ).rejects.toMatchObject({ kind: "cancelled" });
  expect(mock).toHaveBeenCalledTimes(1);
});
it("rejects malformed JSON", async () => {
  mockFetch().mockResolvedValue(
    new Response("{", { headers: { "content-type": "application/json" } }),
  );
  await expect(commerce.json("/example")).rejects.toMatchObject({
    kind: "invalid-response",
  });
});
it("separates raw SSE bytes from JSON decoding", async () => {
  const sse = () =>
    new Response(": heartbeat\n\n", {
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
    });
  const raw = sse();
  mockFetch()
    .mockResolvedValueOnce(raw)
    .mockResolvedValueOnce(sse())
    .mockResolvedValueOnce(Response.json({}));
  expect(await genie.stream("/example", { method: "POST" })).toBe(raw.body);
  expect(raw.bodyUsed).toBe(false);
  await expect(genie.json("/example")).rejects.toMatchObject({
    kind: "invalid-response",
  });
  await expect(genie.stream("/example")).rejects.toMatchObject({
    kind: "invalid-response",
  });
});
