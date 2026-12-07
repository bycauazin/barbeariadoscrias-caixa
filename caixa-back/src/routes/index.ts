import { Router } from "express";
import admin from "./admin.ts";
import appointments from "./appointments.ts";
import auth from "./auth.ts";
import history from "./history.ts";
import { recordHistory } from "../middlewares/history.ts";
import security from "./security.ts";
import shop from "./shop.ts";
import services from "./services.ts";
import sharedBills from "./sharedBills.ts";
import telegram from "./telegram.ts";
import shopData from "./shopData.ts";
import tab from "./tab.ts";

/** All /api/v1 routes. Each file only connects auth → Form → Controller. */
const router = Router();

router.use(auth);
router.use(security);
router.use(admin);
router.use(shop);
router.use(history);
router.use(telegram);
// From here on, every request that changes the shop's or a barber's data goes to the Histórico
// (login, security, invites and undo above do not).
router.use(recordHistory);
router.use(shopData);
router.use(services);
router.use(appointments);
router.use(tab);
router.use(sharedBills);

export default router;
