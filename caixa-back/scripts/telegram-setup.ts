/**
 * Points the bot at the deployed API and sets its command menu:
 *
 *   npm run telegram:setup -- https://seu-app.vercel.app        (with .env)
 *   npm run telegram:setup:prod -- https://seu-app.vercel.app   (with .env.production)
 *   npm run telegram:setup -- --info                            (only shows the current state)
 *
 * Needs TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME and TELEGRAM_WEBHOOK_SECRET.
 * Telegram then sends every message to POST /api/telegram/webhook with the
 * secret in a header; the API ignores anything without it.
 */
import { env } from "../src/config/env.ts";
import { telegramApi } from "../src/services/telegram/telegramApi.ts";

const COMMANDS = [
  { command: "novo", description: "Lançar atendimento por botões" },
  { command: "hoje", description: "Quanto fiz hoje" },
  { command: "fechamento", description: "Fechamento do dia por forma de pagamento" },
  { command: "desfazer", description: "Desfazer o último lançamento" },
  { command: "ajuda", description: "O que eu entendo" },
  { command: "desconectar", description: "Desligar este chat da sua conta" },
];

async function main() {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) throw new Error("Preencha TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME e TELEGRAM_WEBHOOK_SECRET no .env.");
  const arg = process.argv[2];
  if (arg && arg !== "--info") {
    const origin = new URL(arg).origin;
    if (!origin.startsWith("https://")) throw new Error("O Telegram só chama endereços https://.");
    await telegramApi.setWebhook(`${origin}/api/telegram/webhook`, env.TELEGRAM_WEBHOOK_SECRET);
    await telegramApi.setCommands(COMMANDS);
    console.log(`✔ Webhook: ${origin}/api/telegram/webhook\n✔ Menu de comandos atualizado.`);
  }
  const info = await telegramApi.getWebhookInfo();
  console.log(`\nWebhook atual: ${info.url || "(nenhum — use npm run telegram:poll no computador)"}`);
  console.log(`Mensagens na fila: ${info.pending_update_count ?? 0}`);
  if (info.last_error_message) console.log(`Último erro do Telegram: ${info.last_error_message}`);
}

main().catch((error) => {
  console.error(`\n✖ ${error.message}`);
  process.exitCode = 1;
});
