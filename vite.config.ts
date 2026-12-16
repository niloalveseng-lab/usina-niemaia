import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { pwa } from "./pwa/plugin.ts";

export default defineConfig({
  plugins: [react(), tailwindcss(), pwa()],
  base: process.env.VITE_BASE ?? "/",
  build: { chunkSizeWarningLimit: 900 },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
} as never);
