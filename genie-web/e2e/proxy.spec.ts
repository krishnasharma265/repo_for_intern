import { createServer as createHttpServer } from "node:http";
import { once } from "node:events";
import { test, expect } from "@playwright/test";
import { createServer } from "vite";
import { developmentProxy } from "../proxy";

test("proxy forwards JSON, authorization and streaming bytes to isolated upstreams", async () => {
  const upstreams = ["commerce", "genie"].map((service) =>
    createHttpServer(async (req, res) => {
      let body = "";
      for await (const chunk of req) body += chunk;
      if (req.url === "/chat/stream") {
        if (
          req.method !== "POST" ||
          req.headers.authorization !== "Bearer fixture" ||
          req.headers.accept !== "text/event-stream" ||
          body !== JSON.stringify({ message: "fixture" })
        ) {
          res.writeHead(400).end();
          return;
        }
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        res.write(": heartbeat\n\n");
        // Keep the response open so buffering cannot pass the first-byte check.
        return;
      }
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          service,
          path: req.url,
          method: req.method,
          body,
          authorization: req.headers.authorization,
        }),
      );
    }),
  );
  const origins: string[] = [];
  try {
    for (const server of upstreams) {
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      const address = server.address();
      if (!address || typeof address === "string")
        throw new Error("No fixture port");
      origins.push(`http://127.0.0.1:${address.port}`);
    }
    const vite = await createServer({
      configFile: false,
      envDir: false,
      optimizeDeps: { noDiscovery: true },
      appType: "custom",
      server: {
        host: "127.0.0.1",
        port: 0,
        hmr: false,
        proxy: developmentProxy({
          COMMERCE_PROXY_TARGET: origins[0],
          GENIE_PROXY_TARGET: origins[1],
        }),
      },
    });
    try {
      await vite.listen();
      const origin = vite.resolvedUrls?.local[0];
      if (!origin) throw new Error("No Vite address");
      for (const [path, upstream] of [
        ["/genie/sessions?limit=1", "/genie/sessions/?limit=1"],
        [
          "/genie/sessions?limit=20&offset=20",
          "/genie/sessions/?limit=20&offset=20",
        ],
        ["/genie/sessions/abc/history", "/genie/sessions/abc/history"],
      ] as const) {
        const response = await fetch(new URL("api/commerce" + path, origin), {
          headers: { Authorization: "Bearer fixture" },
          redirect: "error",
        });
        expect(await response.json()).toMatchObject({
          path: upstream,
          method: "GET",
          authorization: "Bearer fixture",
        });
      }
      for (const [service, path, upstream] of [
        ["commerce", "/genie/sessions", "/genie/sessions/"],
        ["genie", "/chat?q=a%20b", "/chat/?q=a%20b"],
      ] as const) {
        const body = JSON.stringify(
          service === "commerce"
            ? { title: "fixture" }
            : { message: "fixture" },
        );
        const response = await fetch(new URL(`api/${service}${path}`, origin), {
          method: "POST",
          headers: {
            Authorization: "Bearer fixture",
            "Content-Type": "application/json",
          },
          body,
        });
        expect(await response.json()).toEqual({
          service,
          path: upstream,
          body,
          method: "POST",
          authorization: "Bearer fixture",
        });
      }
      for (const path of [
        "commerce/auth/token/exchange",
        "commerce/mcp",
        "genie/mcp",
      ]) {
        const blocked = await fetch(new URL("api/" + path, origin));
        expect(blocked.status).toBe(404);
      }
      const stream = await fetch(new URL("api/genie/chat/stream", origin), {
        method: "POST",
        headers: {
          Authorization: "Bearer fixture",
          Accept: "text/event-stream",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ message: "fixture" }),
        signal: AbortSignal.timeout(5000),
      });
      const reader = stream.body?.getReader();
      expect(new TextDecoder().decode((await reader?.read())?.value)).toBe(
        ": heartbeat\n\n",
      );
      await reader?.cancel();
    } finally {
      for (const server of upstreams) server.closeAllConnections();
      await vite.close();
    }
  } finally {
    for (const server of upstreams) server.close();
  }
});
