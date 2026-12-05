import type { Prisma } from "@prisma/client";
import { prisma } from "../database/prisma.ts";
import type { DaoOptions, Tx } from "../database/types.ts";

/**
 * Telegram links (chat ↔ user) and the bot's drafts. A chat is tied to one
 * user; drafts are always read with their owner's id, so a button tapped in
 * one chat can never reach another user's draft.
 */
class TelegramDao {
  db(options: DaoOptions = {}): Tx {
    return options.tx ?? prisma;
  }

  findLinkByUser(userId: string, options: DaoOptions = {}) {
    return this.db(options).telegramLink.findUnique({ where: { userId } });
  }

  /** The chat's link with the user's sign-in state (the bot refuses users who can no longer sign in). */
  findLinkByChat(chatId: number | string, options: DaoOptions = {}) {
    return this.db(options).telegramLink.findUnique({
      where: { chatId: BigInt(chatId) },
      include: { user: { select: { id: true, name: true, approvedAt: true, emailVerifiedAt: true, demoExpiresAt: true } } },
    });
  }

  /** Ties the chat to the user, replacing any previous link of either side. */
  async link(userId: string, chatId: number | string, username: string | null | undefined, options: DaoOptions = {}) {
    const db = this.db(options);
    await db.telegramLink.deleteMany({ where: { OR: [{ userId }, { chatId: BigInt(chatId) }] } });
    return db.telegramLink.create({ data: { userId, chatId: BigInt(chatId), username: username ?? null } });
  }

  async unlink(userId: string, options: DaoOptions = {}) {
    await this.db(options).telegramDraft.deleteMany({ where: { userId } });
    return this.db(options).telegramLink.deleteMany({ where: { userId } });
  }

  /** Linked chats of these users (to tell the other partners about a shared bill). */
  chatsOf(userIds: string[], options: DaoOptions = {}) {
    return this.db(options).telegramLink.findMany({ where: { userId: { in: userIds } }, select: { userId: true, chatId: true } });
  }

  // ── Drafts ──

  createDraft(userId: string, payload: Prisma.InputJsonValue, expiresAt: Date, options: DaoOptions = {}) {
    return this.db(options).telegramDraft.create({ data: { userId, payload, expiresAt } });
  }

  /** The user's own draft, if it has not expired. */
  findDraft(userId: string, id: string, options: DaoOptions = {}) {
    return this.db(options).telegramDraft.findFirst({ where: { id, userId, expiresAt: { gt: new Date() } } });
  }

  /** The user's newest live draft (the bot waits for a typed value or name for it). */
  findLatestDraft(userId: string, options: DaoOptions = {}) {
    return this.db(options).telegramDraft.findFirst({ where: { userId, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } });
  }

  /** Replaces the user's draft content and gives it a new deadline; 0 when it is gone. */
  async updateDraft(userId: string, id: string, payload: Prisma.InputJsonValue, expiresAt: Date, options: DaoOptions = {}): Promise<number> {
    const { count } = await this.db(options).telegramDraft.updateMany({ where: { id, userId, expiresAt: { gt: new Date() } }, data: { payload, expiresAt } });
    return count;
  }

  /** Returns how many were deleted: 1 decides who handles a button tapped twice. */
  async deleteDraft(userId: string, id: string, options: DaoOptions = {}): Promise<number> {
    const { count } = await this.db(options).telegramDraft.deleteMany({ where: { id, userId } });
    return count;
  }

  deleteAllDrafts(userId: string, options: DaoOptions = {}) {
    return this.db(options).telegramDraft.deleteMany({ where: { userId } });
  }

  deleteStaleDrafts(userId: string, options: DaoOptions = {}) {
    return this.db(options).telegramDraft.deleteMany({ where: { OR: [{ userId, expiresAt: { lte: new Date() } }, { expiresAt: { lte: new Date(Date.now() - 86_400_000) } }] } });
  }
}

export default new TelegramDao();
