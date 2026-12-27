export function destination(from: unknown) {
  return typeof from === "string" &&
    /^\/(?:profile|orders|approve\/[a-f0-9]{64}|(?:chat|orders)\/[\w-]+)?$/.test(
      from,
    )
    ? from
    : "/";
}
