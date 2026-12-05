import { timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";
import { env } from "../config/env.ts";
import TelegramService from "../services/telegram/TelegramService.ts";
import type { TelegramUpdate } from "../services/telegram/telegramApi.ts";
import { BaseController, type Handler } from "./BaseController.ts";

/** Same length and same bytes, in constant time. */
function sameSecret(given: unknown, expected: string | undefined): boolean {
  if (typeof given !== "string" || !expected) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** "Configurações → Telegram" (the user's own link) and the bot's webhook. */
class TelegramController extends BaseController {
  get routes() {
    return { status: "/telegram", link: "/telegram/link" };
  }

  status(): Handler {
    return async (req, res) => {
      this.ok(res, await TelegramService.status(this.userId(req)));
    };
  }

  createLink(): Handler {
    return async (req, res) => {
      this.created(res, await TelegramService.createLink(this.userId(req)));
    };
  }

  unlink(): Handler {
    return async (req, res) => {
      await TelegramService.unlink(this.userId(req));
      this.noContent(res);
    };
  }

  /**
   * POST /api/telegram/webhook (outside /api/v1: no session, no CSRF).
   * Only Telegram knows the secret header set by `npm run telegram:setup`;
   * anything else gets 404, as if the route did not exist. The update is
   * handled before answering (a serverless function stops after the answer)
   * and always answered 200, so Telegram does not resend a failing update.
   */
  webhook(): RequestHandler {
    return async (req, res) => {
      if (!TelegramService.enabled() || !sameSecret(req.get("x-telegram-bot-api-secret-token"), env.TELEGRAM_WEBHOOK_SECRET)) {
        res.status(404).json({ meta: { success: false }, code: "NOT_FOUND", message: "Rota não encontrada." });
        return;
      }
      await TelegramService.handleUpdate((req.body ?? {}) as TelegramUpdate);
      res.json({ ok: true });
    };
  }
}

export default new TelegramController();
