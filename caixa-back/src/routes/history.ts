import { Router } from "express";
import HistoryController from "../controllers/HistoryController.ts";
import forms from "../forms/index.ts";
import { requireAuth } from "../middlewares/auth.ts";
import { requireShopMember } from "../middlewares/shop.ts";

const router = Router();
const { routes } = HistoryController;

router.get(routes.base, requireAuth, requireShopMember, forms.history.List.validate, HistoryController.list());
router.post(routes.undo, requireAuth, requireShopMember, forms.shared.ById.validate, HistoryController.undo());
router.post(routes.undoFrom, requireAuth, requireShopMember, forms.shared.ById.validate, HistoryController.undoFrom());

export default router;
