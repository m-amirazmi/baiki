import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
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
  plugins: [
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon-64.png", "apple-touch-icon.png", "pwa-192.png", "pwa-512.png", "pwa-maskable-512.png"],
      manifest: {
        name: "Baiki Counter",
        short_name: "Baiki",
        description: "AfixGadget offline-first counter: repair intake, POS and history",
        theme_color: "#111114",
        background_color: "#111114",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "pwa-192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "pwa-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Shell + self-hosted fonts (@fontsource woff2) + icons.
        globPatterns: ["**/*.{js,css,html,svg,png,woff2,woff}"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
  build: {
    rollupOptions: { output: { manualChunks: vendorChunk } },
  },
  server: {
    port: 14200,
    strictPort: true,
  },
  preview: {
    port: 14200,
    strictPort: true,
  },
});
