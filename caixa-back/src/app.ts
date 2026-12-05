import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.ts";
import { loadSession } from "./middlewares/auth.ts";
import { csrfProtection } from "./middlewares/csrf.ts";
import { errorHandler, notFoundHandler } from "./middlewares/errorHandler.ts";
import { noStore } from "./middlewares/noStore.ts";
import { apiRateLimit } from "./middlewares/rateLimit.ts";
import TelegramController from "./controllers/TelegramController.ts";
import routes from "./routes/index.ts";

/** Builds the Express app without listening (tests drive it with supertest). */
export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  if (env.TRUST_PROXY) app.set("trust proxy", 1);

  // The API serves only JSON: lock everything else down.
  app.use(
    helmet({
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      crossOriginResourcePolicy: { policy: "same-origin" },
    }),
  );
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  app.get("/api/health", (_req, res) => res.json({ meta: { success: true }, data: { status: "ok" } }));
  // Telegram's webhook: its own secret header instead of session and CSRF (see TelegramController).
  app.post("/api/telegram/webhook", TelegramController.webhook());
  app.use("/api/v1", noStore, apiRateLimit, csrfProtection, loadSession, routes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
