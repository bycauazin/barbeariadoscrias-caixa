import { Router } from "express";
import AdminController from "../controllers/AdminController.ts";
import forms from "../forms/index.ts";
import { requireAdmin, requireAuth } from "../middlewares/auth.ts";

/** Admins only; anyone else gets 404 (the routes' existence is not revealed). */
const router = Router();
const { routes } = AdminController;

router.get(routes.users, requireAuth, requireAdmin, AdminController.listUsers());
router.get(routes.shops, requireAuth, requireAdmin, AdminController.listShops());
router.post(routes.approve, requireAuth, requireAdmin, forms.shared.ById.validate, AdminController.approve());
router.delete(routes.user, requireAuth, requireAdmin, forms.shared.ById.validate, AdminController.remove());
router.get(routes.signupInvites, requireAuth, requireAdmin, AdminController.listSignupInvites());
router.post(routes.signupInvites, requireAuth, requireAdmin, forms.admin.SignupInviteCreate.validate, AdminController.createSignupInvite());
router.delete(routes.signupInvite, requireAuth, requireAdmin, forms.admin.SignupInviteById.validate, AdminController.cancelSignupInvite());

export default router;
