import TelegramDao from "../../daos/TelegramDao.ts";
import ShopMemberDao from "../../daos/ShopMemberDao.ts";
import { env } from "../../config/env.ts";
import { keepAlive } from "../../utils/keepAlive.ts";
import logger from "../logger.ts";
import { telegramApi } from "./telegramApi.ts";

/**
 * Tells the other active partners of the shop, on Telegram, about a shared
 * bill (an expense, a fixed bill paid, a settlement). Only shared data goes
 * in the text — never anyone's own numbers. Runs in the background: a
 * Telegram hiccup never fails the request that saved the bill.
 */
export function notifyPartners(scope: { shopId: string; userId: string }, text: string): void {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_BOT_USERNAME) return;
  keepAlive(
    (async () => {
      const others = (await ShopMemberDao.listActive(scope.shopId)).map((m) => m.user.id).filter((id) => id !== scope.userId);
      if (others.length === 0) return;
      for (const { chatId } of await TelegramDao.chatsOf(others)) {
        await telegramApi.sendMessage(String(chatId), text).catch((error) => logger.warn("Telegram notice not sent", { error }));
      }
    })().catch((error) => logger.error("Telegram notice failed", { error })),
  );
}
