import { deferredResponse } from "./authFixtures";
import { it, expect, afterEach, vi } from "vitest";
import { authenticated, useAuth, onAccountReset } from "@/stores/auth";
import { ApiError } from "@/api/http";
import { authError, profileChanges } from "@/api/auth";
import { mockLogin, credentials, user, token, reset } from "./authFixtures";

const state = useAuth.getState;
afterEach(reset);

it("establishes a verified dual session with public JSON login and no stored password", async () => {
  const mock = mockLogin();
  expect(await state().login(credentials)).toBe(true);
  expect(mock.mock.calls.map((c) => c[0])).toEqual([
    "/api/commerce/auth/login?target=commerce",
    "/api/commerce/auth/login?target=mcp",
    "/api/commerce/auth/me",
    "/api/commerce/genie/sessions?limit=1",
  ]);
  const headers = mock.mock.calls.map((c) => new Headers(c[1]?.headers));
  for (const i of [0, 1]) {
    expect(headers[i]?.has("Authorization")).toBe(false);
    expect(headers[i]?.get("Content-Type")).toBe("application/json");
    expect(mock.mock.calls[i]?.[1]?.body).toBe(JSON.stringify(credentials));
  }
  const session = state().session!;
  expect(session.user).toEqual(user);
  expect(headers[2]?.get("Authorization")).toBe(
    "Bearer " + session.commerce.value,
  );
  expect(headers[3]?.get("Authorization")).toBe("Bearer " + session.mcp?.value);
  expect(JSON.stringify(state())).not.toContain(credentials.password);
  expect(localStorage.length + sessionStorage.length).toBe(0);
  mock
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json([]));
  await authenticated.genie("/chat");
  await authenticated.commerce("/genie/sessions");
  for (const [, options] of mock.mock.calls.slice(4))
    expect(new Headers(options?.headers).get("Authorization")).toBe(
      "Bearer " + session.mcp?.value,
    );
  await expect(
    authenticated.genie("https://unrelated.invalid"),
  ).rejects.toThrow(TypeError);
  expect(mock).toHaveBeenCalledTimes(6);
});

it.each([0, 1, 2, 3])(
  "discards partial login after failure at request %i",
  async (step) => {
    const mock = vi.fn<typeof fetch>();
    for (const value of [token("commerce"), token("mcp"), user].slice(0, step))
      mock.mockResolvedValueOnce(Response.json(value));
    mock.mockResolvedValueOnce(
      Response.json({ detail: "Denied" }, { status: 401 }),
    );
    vi.stubGlobal("fetch", mock);
    expect(await state().login(credentials)).toBe(false);
    expect(state().session).toBeNull();
    expect(state().error?.kind).toBe(step < 2 ? "credentials" : "unauthorized");
    expect(mock).toHaveBeenCalledTimes(step + 1);
  },
);

it("fails closed for the wrong audience", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json(token("mcp"))),
  );
  expect(await state().login(credentials)).toBe(false);
  expect(state().session).toBeNull();
});
it("rejects other accounts during MCP renewal and retains Commerce", async () => {
  const mock = mockLogin();
  await state().login(credentials);
  const primary = state().session?.commerce;
  state().expire("mcp");
  mock.mockResolvedValueOnce(Response.json(token("mcp", "different")));
  expect(await state().reauthenticate(credentials.password)).toBe(false);
  expect(state().session?.mcp).toBeNull();
  mock
    .mockResolvedValueOnce(Response.json(token("mcp")))
    .mockResolvedValueOnce(Response.json([]));
  expect(await state().reauthenticate(credentials.password)).toBe(true);
  expect(state().session?.commerce).toBe(primary);
  expect(
    mock.mock.calls.filter((c) => String(c[0]).includes("target=commerce")),
  ).toHaveLength(1);
});
it("expires credentials separately on 401 and preserves them on 403", async () => {
  const mock = mockLogin();
  await state().login(credentials);
  for (const code of [403, 401, 401])
    mock.mockResolvedValueOnce(Response.json({}, { status: code }));
  await expect(authenticated.genie("/chat")).rejects.toMatchObject({
    status: 403,
  });
  expect(state().session?.mcp).toBeTruthy();
  await expect(authenticated.genie("/chat")).rejects.toMatchObject({
    status: 401,
  });
  expect(state().session?.mcp).toBeNull();
  await expect(authenticated.commerce("/orders")).rejects.toMatchObject({
    status: 401,
  });
  expect(state().session).toBeNull();
  expect(state().error?.kind).toBe("expired");
});
it("prevents a late response from restoring login after logout", async () => {
  const request = deferredResponse();
  const mock = vi.fn().mockReturnValue(request.promise);
  vi.stubGlobal("fetch", mock);
  const attempt = state().login(credentials);
  const cleanup = vi.fn();
  const unsubscribe = onAccountReset(cleanup);
  state().logout();
  unsubscribe();
  expect(cleanup).toHaveBeenCalledOnce();
  request.resolve(Response.json(token("commerce")));
  expect(await attempt).toBe(false);
  expect(state().session).toBeNull();
  expect(state().error).toBeNull();
  expect(mock).toHaveBeenCalledOnce();
});
it("loads, creates and edits an owner profile then isolates the next account", async () => {
  const mock = mockLogin();
  await state().login(credentials);
  const input = {
    city: "Pune",
    address: "Example",
    latitude: 18,
    longitude: 73,
    budget: "500.00",
    diet: "veg" as const,
    allergens: [],
  };
  const saved = {
    ...input,
    user_id: user.id,
    updated_at: new Date().toISOString(),
  };
  mock
    .mockResolvedValueOnce(Response.json({}, { status: 404 }))
    .mockResolvedValueOnce(Response.json(saved))
    .mockResolvedValueOnce(Response.json({ ...saved, budget: "250.00" }));
  await state().loadProfile();
  expect(state().profileState).toBe("ready");
  await state().saveProfile(input);
  await state().saveProfile({ ...input, budget: "250.00" });
  expect(state().profile?.budget).toBe("250.00");
  expect(mock.mock.calls[6]?.[1]?.body).toBe(
    JSON.stringify({ budget: "250.00" }),
  );
  expect(profileChanges(saved, { ...input, city: "Delhi" })).toEqual({
    city: "Delhi",
    address: input.address,
    latitude: 18,
    longitude: 73,
  });
  expect(mock.mock.calls.slice(4).map((c) => c[1]?.method)).toEqual([
    "GET",
    "POST",
    "PATCH",
  ]);
  for (const [, options] of mock.mock.calls.slice(4))
    expect(new Headers(options?.headers).get("Authorization")).toBe(
      "Bearer " + state().session?.commerce.value,
    );
  state().logout();
  const next = {
    id: "aaaaaaaa-bbbb-4111-8222-cccccccccccc",
    name: "Second",
    email: "second@example.com",
  };
  mockLogin(next);
  await state().login({ ...credentials, email: next.email });
  expect(state().session?.user).toEqual(next);
  expect(state().profile).toBeNull();
});
it.each([
  [403, "forbidden"],
  [422, "validation"],
  [409, "conflict"],
  [503, "server"],
] as const)("normalizes %i without leaking input", (code, kind) => {
  const error = authError(new ApiError("http", code, credentials), "register");
  expect(error.kind).toBe(kind);
  expect(error.message).not.toContain(credentials.password);
});
it("reports connectivity errors", () =>
  expect(authError(new ApiError("network"), "login").kind).toBe("network"));

it("ignores stale MCP failures after renewing the same account", async () => {
  const mock = mockLogin();
  await state().login(credentials);
  const deferred = deferredResponse();
  mock.mockReturnValueOnce(deferred.promise);
  const original = authenticated.genie("/chat");
  state().expire("mcp");
  mock
    .mockResolvedValueOnce(Response.json(token("mcp")))
    .mockResolvedValueOnce(Response.json([]));
  await state().reauthenticate(credentials.password);
  deferred.resolve(Response.json({}, { status: 401 }));
  await expect(original).rejects.toMatchObject({ status: 401 });
  expect(state().session?.mcp).toBeTruthy();
});

it("rejects another user's profile and shows save errors without dropping the session", async () => {
  const mock = mockLogin();
  await state().login(credentials);
  mock.mockResolvedValueOnce(Response.json({ user_id: "wrong-account" }));
  await state().loadProfile();
  expect(state().profileState).toBe("failed");
  expect(state().profile).toBeNull();
  mock.mockRejectedValueOnce(new TypeError());
  await state().saveProfile({
    city: "Pune",
    address: "Example",
    latitude: 18,
    longitude: 73,
    budget: "100",
    diet: "veg",
    allergens: [],
  });
  expect(state().profileError?.kind).toBe("network");
  expect(state().session?.user.id).toBe(user.id);
});

it.each([403, 404, 503])(
  "keeps history outages distinct from MCP denial (%i)",
  async (status) => {
    const mock = vi.fn<typeof fetch>();
    for (const value of [token("commerce"), token("mcp"), user])
      mock.mockResolvedValueOnce(Response.json(value));
    mock.mockResolvedValueOnce(new Response(null, { status }));
    vi.stubGlobal("fetch", mock);
    expect(await state().login(credentials)).toBe(status !== 403);
    expect(state().error?.kind).toBe(status === 403 ? "forbidden" : undefined);
    expect(Boolean(state().session?.mcp)).toBe(status !== 403);
  },
);
