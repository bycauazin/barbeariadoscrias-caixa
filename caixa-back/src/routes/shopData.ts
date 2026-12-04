import { Router } from "express";
import ShopController from "../controllers/ShopController.ts";
import forms from "../forms/index.ts";
import { requireAuth } from "../middlewares/auth.ts";
import { requireShopMember } from "../middlewares/shop.ts";

/**
 * Routes that change the shop's or a barber's data: mounted after
 * recordHistory, so each change goes to the Histórico (shop or individual).
 * Each stage adds its routers next to this one.
 */
const router = Router();
const { routes } = ShopController;

router.patch(routes.shop, requireAuth, requireShopMember, forms.shop.Update.validate, ShopController.update());

export default router;
