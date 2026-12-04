import type { RequestHandler } from "express";
import HistoryService from "../services/HistoryService.ts";
import logger from "../services/logger.ts";
import { changesOf, runWithHistory, scopeOf } from "../shared/history.ts";

const READS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Records the request in the "Histórico" when it changes tracked data: the
 * DAO writes made while it runs are collected (shared/history.js) and, right
 * before the response goes out, saved as one action of its scope (individual
 * or shop), in the requester's shop (`req.scope`, from requireShopMember).
 * Its id is sent in the `X-History-Action` header, so the screen can offer
 * "Desfazer" at once. Failed requests (4xx/5xx) are not recorded: their
 * transaction rolled back.
 */
export const recordHistory: RequestHandler = (req, res, next) => {
  if (READS.has(req.method)) return next();
  return runWithHistory((context) => {
    const end = res.end;
    let finished = false;
    // `end` has several overloads; this wrapper passes whatever it got straight through.
    res.end = function endWithHistory(this: typeof res, ...args: Parameters<typeof end>) {
      if (finished) return end.apply(this, args);
      finished = true;
      const user = req.auth?.user;
      const changes = changesOf(context);
      if (!user || res.statusCode >= 400 || changes.length === 0) return end.apply(this, args);
      const author = { userId: user.id, authorName: user.name, shopId: req.scope?.shopId ?? null };
      HistoryService.save(scopeOf(context), author, changes)
        .then((id) => {
          if (id && !res.headersSent) res.setHeader("X-History-Action", id);
        })
        .catch((error) => logger.error("History not saved", { path: req.originalUrl, userId: user.id, error }))
        .finally(() => end.apply(this, args));
      return this;
    } as typeof end;
    next();
  });
};
