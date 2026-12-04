import ShopMemberDao from "../daos/ShopMemberDao.js";
import { AppError, UnauthorizedError } from "../shared/errors.js";

/**
 * Second step of every shop route (after requireAuth): finds the signed-in
 * user's active membership and sets `req.scope = { userId, shopId, timezone }`.
 *
 * The shop always comes from here — from the session's user — and never from
 * the URL, the body or the bot. Since a user belongs to one shop at most, the
 * routes do not even take a shop id (`/shop`, not `/shops/:id`).
 *
 * Without a shop (just approved, invite not used yet): 403 NO_SHOP, so the app
 * shows "entrar com um convite". Nothing about any shop is revealed.
 */
export async function requireShopMember(req, _res, next) {
  const userId = req.auth?.user?.id;
  if (!userId) return next(new UnauthorizedError());
  const membership = await ShopMemberDao.findActiveByUser(userId);
  if (!membership) return next(new AppError("NO_SHOP", "Você ainda não faz parte de uma barbearia.", 403));
  req.scope = Object.freeze({ userId, shopId: membership.shopId, timezone: membership.shop.timezone, shopName: membership.shop.name });
  next();
}
