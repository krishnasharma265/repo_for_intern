import config from "../../vercel.json";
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

it.each([
  ["commerce", "/genie/sessions", "/genie/sessions/"],
  ["commerce", "/restaurants", "/restaurants"],
  ["commerce", "/cart", "/cart"],
  ["commerce", "/orders", "/orders"],
  ["genie", "/chat", "/chat/"],
  ["genie", "/chat/stream", "/chat/stream"],
])(
  "maps %s%s to its canonical upstream in both proxies",
  (service, path, canonical) => {
    const prefix = "/api/" + service;
    const source = prefix + path;
    const query = "?limit=1&query=a%20b";
    expect(
      developmentProxy({})["^" + prefix + "/"]?.rewrite?.(source + query),
    ).toBe(canonical + query);
    const rule = config.rewrites.find(
      (r) => r.source === source || r.source === source + "/:path*",
    );
    expect(rule?.source).toBe(source);
    expect(new URL(rule!.destination).pathname).toBe(canonical);
  },
);
