import { defineConfig } from "@vite-pwa/assets-generator/config";

/**
 * App icons from public/logo.svg (the barber pole on a graphite rounded square):
 * `npm run icons` writes them to public/. favicon.svg is a copy of logo.svg.
 */
export default defineConfig({
  headLinkOptions: { preset: "2023" },
  preset: {
    // The logo already has its graphite rounded square: no extra margin.
    transparent: { sizes: [64, 192, 512], padding: 0, favicons: [[48, "favicon.ico"]] },
    // Android crops maskable icons to a circle/squircle: a margin keeps the pole inside the safe zone.
    maskable: { sizes: [512], padding: 0.12, resizeOptions: { background: "#1C1B19" } },
    apple: { sizes: [180], padding: 0.08, resizeOptions: { background: "#1C1B19" } },
  },
  images: ["public/logo.svg"],
});
