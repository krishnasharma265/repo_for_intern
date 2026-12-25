import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { developmentProxy } from "./proxy.ts";

export default defineConfig(({ mode, command }) => ({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy:
      command === "serve"
        ? developmentProxy(
            loadEnv(mode, process.cwd(), [
              "COMMERCE_PROXY_TARGET",
              "GENIE_PROXY_TARGET",
            ]),
          )
        : {},
  },
  preview: { host: "127.0.0.1", proxy: {} },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/tests/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
}));
