import { vi } from "vitest";
import { useAuth } from "@/stores/auth";
export const user = {
  id: "11111111-2222-4333-8444-555555555555",
  name: "Test User",
  email: "tester@example.com",
};
export const credentials = { email: user.email, password: "example-input" };
export function token(target: string, sub = user.id, ttl = 900) {
  const payload = btoa(
    JSON.stringify({
      sub,
      exp: Math.floor(Date.now() / 1000) + ttl,
      type: "access",
      aud: "twiggy-" + target,
    }),
  );
  return { access_token: "test." + payload + ".test", token_type: "bearer" };
}
export function mockLogin(account = user) {
  const mock = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(token("commerce", account.id, 86400)))
    .mockResolvedValueOnce(Response.json(token("mcp", account.id)))
    .mockResolvedValueOnce(Response.json(account))
    .mockResolvedValueOnce(Response.json([]));
  vi.stubGlobal("fetch", mock);
  return mock;
}
export function reset() {
  useAuth.getState().logout();
  vi.unstubAllGlobals();
  vi.useRealTimers();
}

export function deferredResponse() {
  let resolve!: (value: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
