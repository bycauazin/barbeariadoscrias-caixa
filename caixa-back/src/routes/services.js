import { Router } from "express";
import ServiceController from "../controllers/ServiceController.js";
import forms from "../forms/index.js";
import { requireAuth } from "../middlewares/auth.js";
import { requireShopMember } from "../middlewares/shop.js";

/** "Serviços" (shop level). Mounted after recordHistory: changes go to the shop's history. */
const router = Router();
const { routes } = ServiceController;
const member = [requireAuth, requireShopMember];

router.get(routes.base, ...member, ServiceController.list());
router.post(routes.base, ...member, forms.service.Create.validate, ServiceController.create());
router.post(routes.suggested, ...member, ServiceController.loadSuggested());
router.put(routes.order, ...member, forms.service.Reorder.validate, ServiceController.reorder());
router.patch(routes.byId, ...member, forms.service.Update.validate, ServiceController.update());
router.delete(routes.byId, ...member, forms.shared.ById.validate, ServiceController.remove());

export default router;
