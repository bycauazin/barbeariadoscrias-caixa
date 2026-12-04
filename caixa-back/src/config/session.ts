import { env } from "./env.ts";

/** `__Host-` prefix forces Secure + Path=/ + no Domain in production. */
export const SESSION_COOKIE = env.isProduction ? "__Host-caixa_session" : "caixa_session";

export const sessionCookieOptions = Object.freeze({
  httpOnly: true,
  secure: env.isProduction,
  sameSite: "lax" as const,
  path: "/",
});
