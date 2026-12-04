import type { ErrorRequestHandler, RequestHandler } from "express";
import logger from "../services/logger.ts";
import { AppError, RateLimitError, type ErrorFields } from "../shared/errors.ts";

/** Unknown route → 404 in the standard error shape. */
export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ meta: { success: false }, code: "NOT_FOUND", message: "Rota não encontrada." });
};

/**
 * Global error handler. Response shape:
 *   { meta: { success: false }, code, message, fields? }
 * `fields` lists per-field validation messages (shown next to the inputs).
 * Unknown errors become a generic 500 — internal details are only logged.
 */
// eslint-disable-next-line no-unused-vars
export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, _next) => {
  const fail = (status: number, code: string, message: string, fields?: ErrorFields) =>
    res.status(status).json({ meta: { success: false }, code, message, ...(fields ? { fields } : {}) });

  if (err instanceof RateLimitError) res.set("Retry-After", String(err.retryAfterSeconds));
  if (err instanceof AppError) return fail(err.status, err.code, err.message, err.fields);
  // body-parser marks its own errors with `type`.
  const type = typeof err === "object" && err !== null && "type" in err ? err.type : undefined;
  if (type === "entity.parse.failed") return fail(400, "BAD_JSON", "JSON inválido.");
  if (type === "entity.too.large") return fail(413, "PAYLOAD_TOO_LARGE", "Requisição muito grande.");

  // Metadata only — never the request body (passwords, amounts).
  logger.error("Unhandled error", { method: req.method, path: req.originalUrl, userId: req.auth?.user?.id, error: err });
  fail(500, "INTERNAL_ERROR", "Erro inesperado. Tente novamente.");
};
