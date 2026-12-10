import { Router } from "express";
import AppointmentController from "../controllers/AppointmentController.ts";
import forms from "../forms/index.ts";
import { requireAuth } from "../middlewares/auth.ts";
import { requireShopMember } from "../middlewares/shop.ts";

/**
 * Atendimentos and clientes (individual). Mounted after recordHistory: changes
 * go to the barber's own history. The barber always comes from the session.
 */
const router = Router();
const { routes } = AppointmentController;
const member = [requireAuth, requireShopMember];

router.get(routes.base, ...member, forms.appointment.Day.validate, AppointmentController.day());
router.get(routes.topServices, ...member, AppointmentController.topServices());
router.get(routes.clients, ...member, AppointmentController.clients());
router.post(routes.clients, ...member, forms.client.Create.validate, AppointmentController.createClient());
router.patch(routes.client, ...member, forms.client.Rename.validate, AppointmentController.renameClient());
router.post(routes.mergeClient, ...member, forms.client.Merge.validate, AppointmentController.mergeClient());
router.get(routes.reports, ...member, forms.report.Query.validate, AppointmentController.report());
router.post(routes.base, ...member, forms.appointment.Create.validate, AppointmentController.create());
router.get(routes.byId, ...member, forms.shared.ById.validate, AppointmentController.get());
router.put(routes.byId, ...member, forms.appointment.Update.validate, AppointmentController.update());
router.delete(routes.byId, ...member, forms.shared.ById.validate, AppointmentController.remove());

export default router;
