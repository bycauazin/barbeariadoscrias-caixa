/**
 * Lets work started during a request finish after the response is sent.
 *
 * On Vercel the function may be frozen as soon as the response goes out, so
 * the pending work is handed to the platform's `waitUntil` (the same request
 * context that `@vercel/functions` reads). Locally, and on any normal Node
 * server, the process keeps running anyway and this does nothing.
 */
type RequestContext = { get?: () => { waitUntil?: (promise: Promise<unknown>) => void } | undefined };

export function keepAlive(promise: Promise<unknown>): void {
  const context = (globalThis as Record<symbol, RequestContext | undefined>)[Symbol.for("@vercel/request-context")];
  context?.get?.()?.waitUntil?.(promise);
}
