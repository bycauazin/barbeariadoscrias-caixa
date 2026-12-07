import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
// vitest/config: vite's defineConfig, with the `test` block typed.
import { defineConfig } from "vitest/config";
import { VitePWA } from "vite-plugin-pwa";

/**
 * Installable app (PWA). The service worker caches only the build (JS, CSS,
 * fonts, icons) and serves index.html for the React Router routes. Nothing
 * from /api is ever cached: those answers are private data (a barber's own numbers) tied to the
 * session cookie, so they always go to the network (NetworkOnly).
 */
const pwa = VitePWA({
  registerType: "autoUpdate",
  injectRegister: false, // registered in src/lib/pwa.ts (shows "Atualizado")
  devOptions: { enabled: false }, // no service worker in npm run dev
  includeAssets: ["favicon.ico", "favicon.svg", "apple-touch-icon.png"],
  manifest: {
    name: "Barbearia dos Crias",
    short_name: "Crias",
    description: "Caixa da barbearia: lance atendimentos e divida as contas entre os sócios.",
    lang: "pt-BR",
    // Opens straight on Hoje (not the landing); the id keeps phones that already installed it on the same app.
    id: "/",
    start_url: "/hoje",
    scope: "/",
    display: "standalone",
    theme_color: "#161514",
    background_color: "#161514",
    icons: [
      { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
      { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
      { src: "maskable-icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  },
  workbox: {
    globPatterns: ["**/*.{js,css,html,woff2,svg,png,ico}"],
    // The landing's 3D pole (three.js, ~140 kB gzip) is fetched only when the landing opens, never precached
    // for people who just use the app.
    globIgnores: ["**/Pole3D-*.js"],
    navigateFallback: "/index.html",
    navigateFallbackDenylist: [/^\/api(?:\/|$)/],
    cleanupOutdatedCaches: true,
    runtimeCaching: [{ urlPattern: ({ url }) => url.pathname.startsWith("/api/"), handler: "NetworkOnly" }],
  },
});

const API_TARGET = process.env.CAIXA_API_URL ?? "http://localhost:3335";

export default defineConfig({
  plugins: [react(), tailwindcss(), pwa],
  // The 3D pole chunk (three.js) is ~550 kB before gzip and loads only on the landing (lazy).
  build: { chunkSizeWarningLimit: 600 },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: {
    port: 5175,
    strictPort: true,
    // The browser only talks to the Vite origin; /api is forwarded to caixa-back (port 3335; Cacau uses 3333 and Routine 3334).
    // Same origin => the HttpOnly session cookie works without CORS.
    proxy: { "/api": { target: API_TARGET, changeOrigin: false } },
  },
  preview: {
    port: 4175,
    proxy: { "/api": { target: API_TARGET, changeOrigin: false } },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
