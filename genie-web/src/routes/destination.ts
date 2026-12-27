export function destination(from: unknown) {
  return typeof from === "string" &&
    /^\/(?:profile|orders|approve\/[a-f0-9]{64}(?:\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})?|(?:chat|orders)\/[\w-]+)?$/.test(
      from,
    )
    ? from
    : "/";
}
