import { Router } from "express";
import TelegramController from "../controllers/TelegramController.ts";
import { blockDemo, requireAuth } from "../middlewares/auth.ts";

/**
 * The user's own Telegram link ("auth": an account setting, not shop data).
 * The webhook is mounted in app.ts, outside /api/v1.
 */
const router = Router();
const { routes } = TelegramController;

router.get(routes.status, requireAuth, TelegramController.status());
// The demo account never links a real chat.
router.post(routes.link, requireAuth, blockDemo, TelegramController.createLink());
router.delete(routes.link, requireAuth, TelegramController.unlink());

export default router;
