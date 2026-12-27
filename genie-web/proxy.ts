import type { ProxyOptions } from "vite";

const targets = {
  commerce: "http://127.0.0.1:8000",
  genie: "http://127.0.0.1:8002",
};

function origin(key: string, value: string) {
  const url = URL.parse(value);
  if (
    !url ||
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      `${key} must be an HTTP(S) origin without credentials, path, query or fragment`,
    );
  }
  return url.origin;
}

export function developmentProxy(env: Record<string, string | undefined>) {
  const proxy: Record<string, ProxyOptions> = {};
  for (const [name, fallback] of Object.entries(targets)) {
    const key = `${name.toUpperCase()}_PROXY_TARGET`;
    const prefix = `/api/${name}`;
    proxy[`^${prefix}/`] = {
      target: origin(key, env[key] ?? fallback),
      changeOrigin: true,
      proxyTimeout: 75000,
      rewrite(path) {
        const route = path.slice(prefix.length);
        const collection = name === "commerce" ? "/genie/sessions" : "/chat";
        return route.split("?", 1)[0] === collection
          ? collection + "/" + route.slice(collection.length)
          : route;
      },
      bypass(req) {
        // Limit the dev proxy to application routes. Reject ambiguous encoded paths.
        const path = req.url?.split("?", 1)[0]?.slice(prefix.length) ?? "";
        const allowed =
          name === "commerce"
            ? /^\/(?:health|auth\/(?:register|login|me)|users|restaurants|dishes|cart|orders|genie\/sessions)(?:\/|$)/
            : /^\/(?:health|chat)(?:\/|$)/;
        if (
          !allowed.test(path) ||
          /[%\\]/.test(path) ||
          /(?:^|\/)\.{1,2}(?:\/|$)/.test(path)
        ) {
          return false;
        }
      },
    };
  }
  return proxy;
}
