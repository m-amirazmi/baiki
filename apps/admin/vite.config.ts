import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";

/** Splits node_modules into stable vendor chunks so no chunk passes Vite's 500 kB advisory. */
function vendorChunk(id: string): string | undefined {
  if (!id.includes("node_modules")) return undefined;
  if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return "react";
  if (/node_modules\/@tanstack\//.test(id)) return "tanstack";
  if (/node_modules\/(dexie|dexie-react-hooks)\//.test(id)) return "dexie";
  if (/node_modules\/(radix-ui|@radix-ui|cmdk|vaul|sonner|lucide-react|class-variance-authority|tailwind-merge|clsx|qrcode\.react)\//.test(id)) {
    return "ui";
  }
  return undefined;
}

// https://vite.dev/config/
export default defineConfig({
  envDir: "../../",
  plugins: [tanstackRouter({ target: "react", autoCodeSplitting: true }), react(), tailwindcss()],
  build: {
    rollupOptions: { output: { manualChunks: vendorChunk } },
  },
  server: {
    port: 14100,
    strictPort: true,
  },
  preview: {
    port: 14100,
    strictPort: true,
  },
});
