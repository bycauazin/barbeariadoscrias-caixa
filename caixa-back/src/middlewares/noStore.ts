import type { RequestHandler } from "express";

/** Every API response is private, per-user data: never cache it. */
export const noStore: RequestHandler = (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
};
