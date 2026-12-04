import type { ValidatedSession } from "../services/security/SessionService.ts";
import type { MemberScope } from "../shared/scope.ts";

/**
 * What the middlewares add to every Express request:
 * - `auth`: the session (loadSession), null when signed out;
 * - `scope`: the member's shop and user (requireShopMember), the only source
 *   of the shop for shop routes;
 * - `validated`: the request parsed by the route's Form (read it through
 *   `BaseController.input`, which gives it the Form's types).
 */
declare global {
  namespace Express {
    interface Request {
      auth?: ValidatedSession | null;
      scope?: MemberScope;
      validated?: { params?: unknown; query?: unknown; body?: unknown };
    }
  }
}

export {};
