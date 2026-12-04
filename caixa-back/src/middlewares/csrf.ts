import type { RequestHandler } from "express";
import { env } from "../config/env.ts";
import { AppError, ForbiddenError } from "../shared/errors.ts";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * True when the Origin header is the address this request was sent to (same-origin):
 * the API is served from the site's own domain (Vercel), so a page on that domain is
 * the app itself, whatever domain the app is reached by (a new domain keeps working
 * before APP_ORIGIN is updated). A browser never lets another site send this Origin.
 * In production only https counts.
 */
function isSameHost(origin: string | undefined, host: string | undefined): boolean {
  if (!origin || !host) return false;
  try {
    const url = new URL(origin);
    if (env.NODE_ENV === "production" && url.protocol !== "https:") return false;
    return url.host === host;
  } catch {
    return false;
  }
}

/**
 * CSRF protection for cookie-authenticated requests:
 * 1. mutating requests must come from the app's own origin (Origin header): APP_ORIGIN,
 *    or the same address the request was sent to;
 * 2. requests with a body must be JSON, which plain HTML forms cannot send.
 * Together with SameSite=Lax cookies, this blocks cross-site forgery.
 */
export const csrfProtection: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();
  const origin = req.get("origin");
  if (origin !== env.APP_ORIGIN && !isSameHost(origin, req.get("host"))) {
    return next(new ForbiddenError("Origem da requisição não permitida."));
  }
  const hasBody = Number(req.get("content-length") ?? 0) > 0 || req.get("transfer-encoding");
  if (hasBody && !req.is("application/json")) {
    return next(new AppError("UNSUPPORTED_MEDIA_TYPE", "Envie os dados em JSON.", 415));
  }
  next();
};
