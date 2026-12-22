import { defineConfig } from "vite";

// Everything is bundled. No external requests are made at runtime.
export default defineConfig({
  base: "/",
  build: {
    target: "es2020",
    outDir: "dist",
    assetsInlineLimit: 0,
    sourcemap: false,
  },
  test: {
    include: ["tests/**/*.test.js"],
    environment: "node",
  },
});
