import { Router } from "express";
import admin from "./admin.js";
import appointments from "./appointments.js";
import auth from "./auth.js";
import history from "./history.js";
import { recordHistory } from "../middlewares/history.js";
import security from "./security.js";
import shop from "./shop.js";
import services from "./services.js";
import shopData from "./shopData.js";

/** All /api/v1 routes. Each file only connects auth → Form → Controller. */
const router = Router();

router.use(auth);
router.use(security);
router.use(admin);
router.use(shop);
router.use(history);
// From here on, every request that changes the shop's or a barber's data goes to the Histórico
// (login, security, invites and undo above do not).
router.use(recordHistory);
router.use(shopData);
router.use(services);
router.use(appointments);

export default router;
