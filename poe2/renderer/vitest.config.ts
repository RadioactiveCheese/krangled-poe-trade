import { defineConfig } from "vitest/config";
import path from "node:path";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    includeSource: ["src/**/*.{js,ts}"],
    globals: true,
    setupFiles: ["./specs/vitest.setup.ts"],
    coverage: {
      exclude: ["*.vue"],
    },
  },
  define: {
    "import.meta.vitest": "undefined",
  },
  resolve: {
    dedupe: ["vue"],
    alias: {
      "@krangled": path.resolve(__dirname, "../../renderer/src"),
      "@": path.resolve(__dirname, "src"),
      "@specs": path.resolve(__dirname, "specs"),
      "@ipc": path.resolve(__dirname, "../ipc"),
      "@/assets/data/en": "./src/parser/en",
    },
  },
});
