import { it, expect } from "vitest";
import { developmentProxy } from "../../proxy";

it.each([
  ["commerce", "8000"],
  ["genie", "8002"],
])("rewrites %s without changing slash or query", (service, port) => {
  const proxy = developmentProxy({})[`^/api/${service}/`];
  expect(proxy?.target).toBe(`http://127.0.0.1:${port}`);
  expect(proxy?.rewrite?.(`/api/${service}/health/?a=b%20c`)).toBe(
    "/health/?a=b%20c",
  );
});
it("rejects invalid upstream configuration", () => {
  expect(() =>
    developmentProxy({ GENIE_PROXY_TARGET: "file:///etc/" }),
  ).toThrow("GENIE_PROXY_TARGET");
});
