export function destination(from: unknown) {
  return typeof from === "string" &&
    /^\/(?:profile|orders|(?:chat|orders)\/[\w-]+)?$/.test(from)
    ? from
    : "/";
}
