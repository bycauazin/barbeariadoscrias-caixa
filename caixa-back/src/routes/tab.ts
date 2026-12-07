import { Router } from "express";
import TabController from "../controllers/TabController.ts";
import forms from "../forms/index.ts";
import { requireAuth } from "../middlewares/auth.ts";
import { requireShopMember } from "../middlewares/shop.ts";

/**
 * Livro da Pimenta (individual): who owes the barber and what. Mounted after
 * recordHistory: changes go to the barber's own history. The barber always
 * comes from the session.
 */
const router = Router();
const { routes } = TabController;
const member = [requireAuth, requireShopMember];

router.get(routes.base, ...member, TabController.overview());
router.get(routes.client, ...member, forms.tab.Client.validate, TabController.client());
router.post(routes.entries, ...member, forms.tab.EntryCreate.validate, TabController.addEntry());
router.patch(routes.entry, ...member, forms.tab.EntryUpdate.validate, TabController.updateEntry());
router.delete(routes.entry, ...member, forms.shared.ById.validate, TabController.removeEntry());
router.post(routes.payments, ...member, forms.tab.PaymentCreate.validate, TabController.receive());
router.delete(routes.payment, ...member, forms.shared.ById.validate, TabController.removePayment());

export default router;
