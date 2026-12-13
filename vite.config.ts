/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { vercelApi } from "./dev/vite-api.ts";

// No environment variables: the demo needs no key and calls no model. The week is
// arithmetic on invented data, so the same build runs the same way everywhere.
export default defineConfig({
  plugins: [react(), tailwindcss(), vercelApi()],
  server: { port: 3060 },
  preview: { port: 4163 },
  build: { target: "es2022", sourcemap: true },
  test: {
    include: ["src/**/*.test.ts", "server/**/*.test.ts", "api/**/*.test.ts"],
    environment: "node",
  },
});
