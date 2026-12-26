export type Options = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  token?: string;
  signal?: AbortSignal;
  body?: unknown;
};
type Failure = "http" | "network" | "cancelled" | "invalid-response";
export class ApiError extends Error {
  constructor(
    readonly kind: Failure,
    readonly status?: number,
    readonly detail?: unknown,
  ) {
    super(status ? `Request failed (${status})` : kind);
    this.name = "ApiError";
  }
}

function transportFailure(signal?: AbortSignal) {
  if (!signal?.aborted) return new ApiError("network");
  return new ApiError(
    "cancelled",
    undefined,
    signal.reason?.name === "TimeoutError" ? "timeout" : undefined,
  );
}

function client(base: "/api/commerce" | "/api/genie") {
  async function send(path: string, options: Options, accept: string) {
    const route = path.split("?", 1)[0] ?? "";
    if (!/^\/(?!\/)[A-Za-z0-9_/-]*$/.test(route) || path.includes("#"))
      throw new TypeError("Expected a service-relative API path");
    const { token, signal, body, method = "GET" } = options;
    const headers = new Headers({ Accept: accept });
    if (token) headers.set("Authorization", `Bearer ${token}`);
    if (body !== undefined) headers.set("Content-Type", "application/json");
    const init: RequestInit = {
      method,
      signal,
      headers,
      body: JSON.stringify(body),
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
    };
    try {
      const response = await fetch(base + path, init);
      const mime = response.headers
        .get("content-type")
        ?.split(";")[0]
        ?.trim()
        .toLowerCase();
      const json = mime === "application/json" || mime?.endsWith("+json");
      if (!response.ok) {
        let detail: unknown;
        if (json) {
          try {
            const error: unknown = await response.json();
            if (error && typeof error === "object" && "detail" in error)
              detail = error.detail;
          } catch (error) {
            if (!(error instanceof SyntaxError)) throw error;
          }
        } else await response.body?.cancel();
        throw new ApiError("http", response.status, detail);
      }
      return { response, json, mime };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw transportFailure(signal);
    }
  }
  return {
    async json(path: string, options: Options = {}): Promise<unknown> {
      const { response, json } = await send(path, options, "application/json");
      if (response.status === 204 || response.status === 205) return undefined;
      if (response.body && !json) {
        await response.body.cancel();
        throw new ApiError("invalid-response", response.status);
      }
      let text: string;
      try {
        text = await response.text();
      } catch {
        throw transportFailure(options.signal);
      }
      if (text.length === 0) return undefined;
      try {
        return JSON.parse(text) as unknown;
      } catch {
        throw new ApiError("invalid-response", response.status);
      }
    },
    async stream(path: string, options: Options = {}) {
      const { response, mime } = await send(path, options, "text/event-stream");
      if (mime !== "text/event-stream" || !response.body) {
        await response.body?.cancel();
        throw new ApiError("invalid-response", response.status);
      }
      return response.body;
    },
  };
}

export const commerce = client("/api/commerce");
export const genie = client("/api/genie");
