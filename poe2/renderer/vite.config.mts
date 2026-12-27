import path from "path";
import fs from "node:fs";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { makeIndexFilesPlugin } from "./src/assets/vite-plugin-make-indexes";

// https://vitejs.dev/config/
export default defineConfig({
  build: {
    target: "esnext",
    assetsInlineLimit: 0,
    sourcemap: true,
  },
  optimizeDeps: {
    esbuildOptions: { target: "esnext" },
  },
  plugins: [
    {
      name: "krangled-presentation-assets",
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const url = new URL(req.url ?? "/", "http://localhost").pathname;
          if (!/^\/(themes\/|images\/(item-display\/|item-symbols\/|influence-[^/]+$))/.test(url)) return next();
          const root = path.resolve(__dirname, "../../renderer/public");
          const file = path.resolve(root, `.${url}`);
          if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return next();
          if (file.endsWith(".css")) res.setHeader("content-type", "text/css");
          fs.createReadStream(file).pipe(res);
        });
      },
      closeBundle() {
        const root = path.resolve(__dirname, "../../renderer/public");
        for (const dir of ["themes", "images/item-display", "images/item-symbols"]) {
          fs.cpSync(path.join(root, dir), path.resolve(__dirname, "dist", dir), { recursive: true });
        }
        for (const file of fs.readdirSync(path.join(root, "images")).filter(file => file.startsWith("influence-"))) {
          fs.copyFileSync(path.join(root, "images", file), path.resolve(__dirname, "dist/images", file));
        }
      },
    },
    vue({
      template: {
        compilerOptions: {
          isCustomElement: (tag) => tag === "webview",
        },
      },
    }),
    makeIndexFilesPlugin(),
  ],
  resolve: {
    dedupe: ["vue", "vue-i18n"],
    alias: {
      "@krangled": path.resolve(__dirname, "../../renderer/src"),
      "@": path.resolve(__dirname, "./src"),
      "@ipc": path.resolve(__dirname, "./src/../../ipc"),
      "@specs": path.resolve(__dirname, "./specs"),
    },
    extensions: [".ts", ".js", ".vue", ".json"],
  },
  define: {
    "import.meta.vitest": "undefined",
  },
  server: {
    fs: { allow: [path.resolve(__dirname), path.resolve(__dirname, "../../renderer"), path.resolve(__dirname, "../ipc")] },
    port: 5174,
    strictPort: true,
    proxy: {
      "^/(config|user-theme|uploads|proxy)": { target: "http://127.0.0.1:8584" },
      "/events": { ws: true, target: "http://127.0.0.1:8584" },
    },
  },
});
