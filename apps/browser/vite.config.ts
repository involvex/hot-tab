import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "../..");
const uiRoot = resolve(repoRoot, "packages/ui");
const outDir = resolve(repoRoot, "dist/chrome");

export default defineConfig({
  root: uiRoot,
  base: "./",
  plugins: [
    react(),
    {
      name: "hot-tab-offscreen-html",
      closeBundle() {
        writeFileSync(
          resolve(outDir, "offscreen.html"),
          `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Hot Tab Offscreen</title>
  </head>
  <body>
    <script type="module" src="./offscreen.js"></script>
  </body>
</html>
`,
        );
      },
    },
  ],
  build: {
    outDir,
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(uiRoot, "index.html"),
        background: resolve(__dirname, "background.ts"),
        offscreen: resolve(__dirname, "offscreen.ts"),
      },
      output: {
        entryFileNames: (chunk) => {
          if (chunk.name === "background") return "background.js";
          if (chunk.name === "offscreen") return "offscreen.js";
          return "assets/[name]-[hash].js";
        },
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]",
      },
    },
  },
});
