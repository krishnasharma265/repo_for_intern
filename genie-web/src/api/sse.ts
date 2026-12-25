export class FrameError extends Error {}
export class SSEParser {
  private decoder = new TextDecoder("utf-8", { fatal: true });
  private line = "";
  private size = 0;
  private event = "";
  private data: string[] = [];
  constructor(
    private readonly limit = 1024 * 1024,
    private readonly accept: (name: string) => boolean = () => true,
  ) {}
  feed(chunk: Uint8Array, emit: (name: string, payload: unknown) => void) {
    for (let offset = 0; offset < chunk.length; offset += 16384) {
      const part = this.decoder.decode(chunk.subarray(offset, offset + 16384), {
        stream: true,
      });
      let start = 0;
      for (let i = 0; i < part.length; i++) {
        if (++this.size > this.limit) throw new FrameError();
        if (part[i] !== "\n") continue;
        const line = (this.line + part.slice(start, i)).replace(/\r$/, "");
        this.line = "";
        start = i + 1;
        if (!line) {
          if (this.data.length && this.accept(this.event)) {
            let value: unknown;
            try {
              value = JSON.parse(this.data.join("\n"));
            } catch {
              throw new FrameError();
            }
            emit(this.event, value);
          }
          this.size = 0;
          this.data = [];
          this.event = "";
          continue;
        }
        const colon = line.indexOf(":");
        const field = colon < 0 ? line : line.slice(0, colon);
        const value = colon < 0 ? "" : line.slice(colon + 1).replace(/^ /, "");
        if (field === "event") this.event = value;
        if (field === "data") this.data.push(value);
      }
      this.line += part.slice(start);
    }
  }
  finish() {
    if (this.decoder.decode() || this.line || this.data.length || this.event)
      throw new FrameError();
  }
}
