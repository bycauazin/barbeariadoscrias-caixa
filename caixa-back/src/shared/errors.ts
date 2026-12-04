/**
 * Domain errors. Services throw these; the error middleware maps them to
 * status codes and safe, user-facing messages (pt-BR). Never put internal
 * details (SQL, stack traces, other users' data) in `message`.
 */

/** Per-field messages (shown next to the inputs), or extra data such as `{ blockedBy }`. */
export type ErrorFields = Record<string, string>;

export class AppError extends Error {
  code: string;
  status: number;
  fields: ErrorFields | undefined;

  constructor(code: string, message: string, status: number, fields?: ErrorFields) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.fields = fields;
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Registro não encontrado.") {
    super("NOT_FOUND", message, 404);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, fields?: ErrorFields) {
    super("CONFLICT", message, 409, fields);
  }
}

export class ValidationError extends AppError {
  constructor(message: string, fields?: ErrorFields) {
    super("VALIDATION_ERROR", message, 422, fields);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Sessão expirada. Faça login novamente.") {
    super("UNAUTHORIZED", message, 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Operação não permitida.") {
    super("FORBIDDEN", message, 403);
  }
}

export class RateLimitError extends AppError {
  retryAfterSeconds: number;

  constructor(message: string, retryAfterSeconds: number) {
    super("RATE_LIMITED", message, 429);
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function prismaErrorCode(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error && typeof error.code === "string") {
    return error.code;
  }
  return undefined;
}

export const isUniqueViolation = (e: unknown): boolean => prismaErrorCode(e) === "P2002";
export const isForeignKeyViolation = (e: unknown): boolean => prismaErrorCode(e) === "P2003";

/**
 * Generic HTTP error, same contract as Desk-API's StatusError:
 * `throw new StatusError(409, "message")`.
 */
export class StatusError extends AppError {
  constructor(status: number, message: string, code = "ERROR") {
    super(code, message, status);
    this.name = "StatusError";
  }
}
