import type { Envelope } from "@/types/api";
import { rememberAction } from "./history";

/**
 * Thin client for caixa-back. All requests go to the same origin (/api),
 * carry the HttpOnly session cookie automatically and exchange JSON only.
 */

/** Shown when a call fails for lack of network (the app itself still opens: PWA cache). */
export const OFFLINE_MESSAGE = "Sem conexão. Seus dados aparecem quando a internet voltar.";

/** caixa-back's error answer: `{ meta: { success: false }, code, message, fields? }`. */
export type ErrorBody = { code?: string; message?: string; fields?: Record<string, string> };

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string>;

  constructor(status: number, body: ErrorBody = {}) {
    super(body.message ?? "Não foi possível concluir a operação.");
    this.name = "ApiError";
    this.status = status;
    this.code = body.code ?? "UNKNOWN";
    this.fields = body.fields ?? {};
  }
}

/** Listeners notified when the API reports the session is gone (401). */
const unauthorizedListeners = new Set<(error: ApiError) => void>();
export function onUnauthorized(listener: (error: ApiError) => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export type ApiOptions = { method?: string; body?: unknown; query?: Record<string, unknown>; signal?: AbortSignal };

/**
 * `path` e.g. "/appointments" (prefixed with /api/v1). `T` is the answer's
 * `data` (a type from @/types/api). An endpoint that answers 204 resolves to
 * null: those calls are awaited without reading the result, so they leave `T`
 * as `unknown`.
 */
export async function api<T = unknown>(path: string, { method = "GET", body, query, signal }: ApiOptions = {}): Promise<Envelope<T>> {
  let url = `/api/v1${path}`;
  if (query) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
    }
    const qs = params.toString();
    if (qs) url += `?${qs}`;
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      signal,
      credentials: "same-origin",
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new ApiError(0, { code: "NETWORK_ERROR", message: OFFLINE_MESSAGE });
  }

  // An action that changed money data: it can be undone (Histórico / "Desfazer" in the toast).
  const historyId = response.headers.get("X-History-Action");
  if (historyId) rememberAction(historyId);

  if (response.status === 204) {
    // The type says Envelope<T>, but no 204 caller reads it (see the doc above).
    return null as unknown as Envelope<T>;
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // non-JSON (e.g. proxy error page)
  }

  if (!response.ok) {
    // caixa-back error shape: { meta: { success: false }, code, message, fields? }
    const error = new ApiError(response.status, (payload as ErrorBody | null) ?? undefined);
    // A 401 on anything but the login calls means the session expired.
    if (response.status === 401 && !path.startsWith("/auth/login")) {
      unauthorizedListeners.forEach((listener) => listener(error));
    }
    throw error;
  }
  return payload as Envelope<T>;
}
