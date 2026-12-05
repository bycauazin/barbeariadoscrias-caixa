import { Router } from "express";
import ShopController from "../controllers/ShopController.ts";
import forms from "../forms/index.ts";
import { blockDemo, requireAuth } from "../middlewares/auth.ts";
import { requireShopMember } from "../middlewares/shop.ts";

/**
 * The shop of the signed-in user. No shop id in any URL: it comes from the
 * session's membership (requireShopMember).
 */
const router = Router();
const { routes } = ShopController;

// Public: what an invite link opens.
router.post(routes.invitePreview, forms.shop.InviteToken.validate, ShopController.preview());
// Signed in without a shop.
router.post(routes.join, requireAuth, forms.shop.InviteToken.validate, ShopController.join());

// Partners. The demo never makes a real invite: signing up with one skips the
// admin's approval, so a demo link would let anyone in without it.
router.get(routes.shop, requireAuth, requireShopMember, ShopController.get());
router.post(routes.invite, requireAuth, requireShopMember, blockDemo, ShopController.createInvite());
router.delete(routes.invite, requireAuth, requireShopMember, ShopController.cancelInvite());
router.get(routes.onboarding, requireAuth, requireShopMember, ShopController.onboarding());
// Not in the Histórico (membership, like invites): audit log only.
router.post(routes.leave, requireAuth, requireShopMember, blockDemo, ShopController.leave());

export default router;
