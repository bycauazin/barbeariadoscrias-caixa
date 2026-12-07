import { defineConfig, devices } from "@playwright/test";

/**
 * Starts its own API (caixa-back `npm run e2e:server`: the TEST database,
 * emptied and seeded, port 3399) and the web app (Vite on 4176, /api sent to
 * 3399). Your `npm run dev` (3335/5175) can stay open. Do not run it at the
 * same time as the API's `npm test` (same test database).
 */
/** Every test starts as someone who has seen the guided tour (it opens by itself once per device). */
const TOUR_SEEN = { cookies: [], origins: [{ origin: "http://localhost:4176", localStorage: [{ name: "caixa-tour-seen", value: "1" }] }] };

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:4176", locale: "pt-BR", timezoneId: "America/Sao_Paulo", trace: "retain-on-failure", storageState: TOUR_SEEN },
  projects: [{ name: "phone", use: { ...devices["Pixel 7"] } }],
  webServer: [
    { command: "npm run e2e:server --prefix ../caixa-back", url: "http://localhost:3399/api/health", timeout: 120_000, reuseExistingServer: false },
    {
      command: "npm run dev --prefix ../caixa-front -- --port 4176",
      url: "http://localhost:4176",
      env: { CAIXA_API_URL: "http://localhost:3399" },
      timeout: 120_000,
      reuseExistingServer: false,
    },
  ],
});
