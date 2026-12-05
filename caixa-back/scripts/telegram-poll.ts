/**
 * Runs the bot on this computer, without a public address (development):
 *
 *   npm run telegram:poll
 *
 * Removes the webhook (Telegram does not deliver to both) and asks Telegram
 * for new messages in a loop. To go back to the deployed bot, run
 * `npm run telegram:setup -- https://seu-app.vercel.app` again.
 */
import { env } from "../src/config/env.ts";
import { prisma } from "../src/database/prisma.ts";
import TelegramService from "../src/services/telegram/TelegramService.ts";
import { telegramApi } from "../src/services/telegram/telegramApi.ts";

let running = true;
process.on("SIGINT", () => {
  running = false;
  console.log("\nParando…");
});

async function main() {
  if (!TelegramService.enabled()) throw new Error("Preencha TELEGRAM_BOT_TOKEN e TELEGRAM_BOT_USERNAME no .env.");
  await telegramApi.deleteWebhook();
  console.log(`Bot @${env.TELEGRAM_BOT_USERNAME} rodando aqui (Ctrl+C para parar).`);
  let offset: number | undefined;
  while (running) {
    try {
      for (const update of await telegramApi.getUpdates(offset)) {
        if (update.update_id !== undefined) offset = update.update_id + 1;
        await TelegramService.handleUpdate(update);
      }
    } catch (error) {
      console.error(`Falha ao buscar mensagens: ${error instanceof Error ? error.message : error}`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(`\n✖ ${error.message}`);
  process.exitCode = 1;
});
