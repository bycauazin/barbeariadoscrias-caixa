import { env } from "../../config/env.ts";
import logger from "../logger.ts";

/**
 * Minimal Telegram Bot API client (only the calls the bot uses). The token
 * never goes into a log: errors log the method name only.
 *
 * Tests replace the transport (`setTelegramTransport`) to read what the bot
 * would send, without any network.
 */

/** A button: its label and the data Telegram sends back when tapped (≤ 64 bytes). */
export type Button = { text: string; data: string };
export type Buttons = Button[][];

export type Transport = (method: string, body: Record<string, unknown>) => Promise<unknown>;

const network: Transport = async (method, body) => {
  if (!env.TELEGRAM_BOT_TOKEN) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: unknown; description?: string };
  if (!json.ok) {
    logger.warn("Telegram API call failed", { method, status: res.status, description: json.description });
    throw new Error(`Telegram ${method} failed: ${json.description ?? res.status}`);
  }
  return json.result;
};

/** In the test suite nothing reaches Telegram: calls go nowhere unless a test listens. */
const offline: Transport = async () => ({});
const defaultTransport = env.isTest ? offline : network;
let transport: Transport = defaultTransport;

/** Tests only: send the calls to `fn` instead of Telegram (null puts the default back). */
export function setTelegramTransport(fn: Transport | null): void {
  transport = fn ?? defaultTransport;
}

/** Inline buttons → Telegram's reply_markup. */
const keyboard = (rows: Buttons | undefined) =>
  rows ? { reply_markup: { inline_keyboard: rows.map((row) => row.map((b) => ({ text: b.text, callback_data: b.data }))) } } : {};

export type TelegramUpdate = {
  update_id?: number;
  message?: { message_id?: number; text?: string; chat?: { id: number | string; type?: string }; from?: { username?: string } };
  callback_query?: { id: string; data?: string; message?: { message_id: number; chat?: { id: number | string } } };
};

export const telegramApi = {
  sendMessage(chatId: number | string, text: string, buttons?: Buttons) {
    return transport("sendMessage", { chat_id: chatId, text, parse_mode: "HTML", link_preview_options: { is_disabled: true }, ...keyboard(buttons) });
  },
  /** Replaces a message's text (and removes its buttons unless new ones are given). */
  editMessage(chatId: number | string, messageId: number, text: string, buttons?: Buttons) {
    return transport("editMessageText", { chat_id: chatId, message_id: messageId, text, parse_mode: "HTML", ...keyboard(buttons ?? []) });
  },
  /** "digitando…" under the chat name for a few seconds. */
  sendChatAction(chatId: number | string, action: "typing") {
    return transport("sendChatAction", { chat_id: chatId, action });
  },
  answerCallback(callbackQueryId: string, text?: string) {
    return transport("answerCallbackQuery", { callback_query_id: callbackQueryId, ...(text ? { text } : {}) });
  },
  setWebhook(url: string, secretToken: string) {
    return transport("setWebhook", { url, secret_token: secretToken, allowed_updates: ["message", "callback_query"], drop_pending_updates: true });
  },
  deleteWebhook() {
    return transport("deleteWebhook", { drop_pending_updates: false });
  },
  async getUpdates(offset: number | undefined): Promise<TelegramUpdate[]> {
    return (await transport("getUpdates", { offset, timeout: 30, allowed_updates: ["message", "callback_query"] })) as TelegramUpdate[];
  },
  setCommands(commands: { command: string; description: string }[]) {
    return transport("setMyCommands", { commands, language_code: "pt" }).then(() => transport("setMyCommands", { commands }));
  },
  async getWebhookInfo(): Promise<{ url?: string; pending_update_count?: number; last_error_message?: string }> {
    return (await transport("getWebhookInfo", {})) as { url?: string; pending_update_count?: number; last_error_message?: string };
  },
};
