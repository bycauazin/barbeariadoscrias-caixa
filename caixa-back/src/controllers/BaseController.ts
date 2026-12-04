import type { Request, RequestHandler, Response } from "express";
import type { FormClass, Validated } from "../forms/BaseForm.ts";
import logger from "../services/logger.ts";
import type { MemberScope } from "../shared/scope.ts";

/** A controller action: an Express handler. */
export type Handler = RequestHandler;

/**
 * Base of every controller (Desk-API pattern). Controllers are thin: each
 * method returns an Express handler `(req, res) => {}` that reads
 * `req.validated`, calls one Service method and answers.
 *
 * Express 5 forwards rejected promises to the error middleware, so handlers
 * do not need try/catch — just let errors throw.
 */
export class BaseController {
  protected readonly logger = logger;

  /** Authenticated user id (routes guarantee `requireAuth` ran first). */
  userId(req: Request): string {
    return this.auth(req).user.id;
  }

  /** The session (routes guarantee `requireAuth` ran first; throws if one forgot it). */
  auth(req: Request) {
    if (!req.auth) throw new Error("Route is missing requireAuth.");
    return req.auth;
  }

  /**
   * The member's scope `{ userId, shopId, timezone }`, set by
   * requireShopMember from the session. Throws when a route forgot the
   * middleware, instead of running without it.
   */
  scope(req: Request): MemberScope {
    if (!req.scope?.shopId || req.scope.userId !== req.auth?.user?.id) throw new Error("Route is missing requireShopMember.");
    return req.scope;
  }

  /** `req.validated`, typed by the Form the route ran (the route and this call name the same Form). */
  input<F extends FormClass>(req: Request, _form: F): Validated<F> {
    if (!req.validated) throw new Error("Route is missing its Form.");
    return req.validated as Validated<F>;
  }

  /** `{ meta: { success: true, ...meta }, data }` */
  ok(res: Response, data: unknown, meta: Record<string, unknown> = {}, status = 200): Response {
    return res.status(status).json({ meta: { success: true, ...meta }, data });
  }

  created(res: Response, data: unknown, meta: Record<string, unknown> = {}): Response {
    return this.ok(res, data, meta, 201);
  }

  noContent(res: Response): Response {
    return res.status(204).end();
  }
}
