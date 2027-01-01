import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === "standalone" ? [viteSingleFile()] : [])],
  build: {
    target: "es2022",
    sourcemap: mode !== "production",
    cssCodeSplit: mode !== "standalone",
    assetsInlineLimit: mode === "standalone" ? 100_000_000 : 4_096,
    ...(mode === "standalone" ? { rollupOptions: { output: { inlineDynamicImports: true } } } : {})
  },
  test: { environment: "jsdom" }
}));