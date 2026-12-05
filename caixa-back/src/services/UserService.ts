import type { User, UserRole } from "@prisma/client";
import { prisma } from "../database/prisma.ts";
import ShopDao from "../daos/ShopDao.ts";
import ShopMemberDao from "../daos/ShopMemberDao.ts";
import UserDao from "../daos/UserDao.ts";
import { withTransaction } from "../database/transaction.ts";
import type { Tx } from "../database/types.ts";
import { ConflictError, isUniqueViolation } from "../shared/errors.ts";
import AuditService from "./AuditService.ts";
import SharedBillsService from "./SharedBillsService.ts";
import logger from "./logger.ts";
import PasswordService from "./security/PasswordService.ts";

/** A new account (validated by the caller). */
export type NewUser = {
  email: string;
  name: string;
  password: string;
  role?: UserRole;
  verified?: boolean;
  approved?: boolean;
  demoExpiresAt?: Date | null;
  pendingShop?: { name?: string | undefined; city?: string | undefined } | null;
};

/** Leaving the shop or deleting the account with money pending between partners. */
export const unsettled = () =>
  new ConflictError("Você ainda tem saldo com seus sócios nas contas da barbearia. Façam o acerto (saldo zerado) e tente de novo.");

class UserService {
  /**
   * Creates a user with settings, atomically. `verified: true` (the
   * `user:create` script) can sign in right away; the public sign-up passes
   * `false` and waits for the e-mail confirmation. A sign-up that opens a new
   * shop passes `approved: false` and `pendingShop`: the platform admin lets
   * it in (and the shop is created then). `inTx(tx, user)` runs more work in
   * the same transaction (claiming an invite).
   */
  async create(
    { email, name, password, role = "USER", verified = true, approved = true, demoExpiresAt = null, pendingShop = null }: NewUser,
    inTx: ((tx: Tx, user: User) => Promise<unknown>) | null = null,
  ): Promise<{ id: string; email: string; name: string; role: UserRole }> {
    const passwordHash = await PasswordService.hash(password);
    const now = new Date();
    try {
      return await withTransaction(async (tx) => {
        const user = await UserDao.createWithSettings(
          {
            email,
            name,
            passwordHash,
            role,
            emailVerifiedAt: verified ? now : null,
            approvedAt: approved ? now : null,
            demoExpiresAt,
            pendingShopName: pendingShop?.name ?? null,
            pendingShopCity: pendingShop?.city ?? null,
          },
          { tx },
        );
        await AuditService.record({ userId: user.id, action: "user.created", entityType: "user", entityId: user.id }, { tx });
        if (inTx) await inTx(tx, user);
        return { id: user.id, email: user.email, name: user.name, role: user.role };
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictError("Já existe um usuário com esse e-mail.");
      throw error;
    }
  }

  /**
   * Deletes an account and everything that is only theirs (LGPD, admin
   * refusing a sign-up). Their individual history goes first: the database
   * refuses to leave it without an owner. If they were the last partner of
   * their shop, the shop goes too (nobody else could ever see it again).
   *
   * Refused while the user's balance with the other partners is not zero
   * (they settle first: "Contas da barbearia"). The shared bills they paid
   * stay for the others, with their name.
   */
  async deleteAccount(userId: string): Promise<void> {
    await withTransaction(async (tx) => {
      const membership = await ShopMemberDao.findActiveByUser(userId, { tx });
      if (membership) await ShopDao.lock(membership.shopId, { tx });
      if (membership && (await SharedBillsService.myNet({ shopId: membership.shopId, userId }, tx)) !== 0) throw unsettled();
      await tx.historyAction.deleteMany({ where: { userId, scope: "INDIVIDUAL" } });
      await UserDao.deleteById(userId, { tx });
      if (membership && (await ShopMemberDao.countActive(membership.shopId, { tx })) === 0) await ShopDao.deleteById(membership.shopId, { tx });
    });
  }

  /** Removes demonstration shops (and their fictional partners) past their time, then the oldest beyond `keep`. Returns how many went. */
  async pruneDemos(keep: number): Promise<number> {
    const demos = await prisma.user.findMany({
      where: { demoExpiresAt: { not: null } },
      orderBy: { demoExpiresAt: "desc" },
      select: { id: true, demoExpiresAt: true, memberships: { select: { shopId: true } } },
    });
    const now = Date.now();
    // Demo visitors and their fictional partner share the shop: count shops, not users.
    const shops: { shopId: string; expired: boolean }[] = [];
    for (const demo of demos) {
      // Only demos are listed, so the date is always there.
      const expired = (demo.demoExpiresAt?.getTime() ?? 0) <= now;
      for (const { shopId } of demo.memberships) {
        const known = shops.find((s) => s.shopId === shopId);
        if (known) known.expired ||= expired; // any partner past its time ends the whole demo
        else shops.push({ shopId, expired });
      }
    }
    const gone = shops.filter((s, i) => s.expired || i >= keep);
    // One shop that cannot go (a real partner in it) must not stop the demo for everyone.
    let removed = 0;
    for (const { shopId } of gone) {
      try {
        await this.deleteDemoShop(shopId);
        removed += 1;
      } catch (error) {
        logger.error("Demo shop not removed", { shopId, error });
      }
    }
    // Demo users left without a shop (half-built demos).
    await prisma.user.deleteMany({ where: { demoExpiresAt: { not: null }, memberships: { none: {} } } });
    return removed;
  }

  /** Deletes a demonstration shop with all of its (fictional) partners. Real accounts are never touched. */
  async deleteDemoShop(shopId: string): Promise<void> {
    await withTransaction(async (tx) => {
      const members = await tx.shopMember.findMany({ where: { shopId }, select: { user: { select: { id: true, demoExpiresAt: true } } } });
      if (members.some((m) => !m.user.demoExpiresAt)) throw new Error("Refusing to delete a shop with a real partner as a demo.");
      await ShopDao.deleteById(shopId, { tx }); // its history and shop data go with it
      await tx.user.deleteMany({ where: { id: { in: members.map((m) => m.user.id) }, demoExpiresAt: { not: null } } });
    });
  }
}

export default new UserService();
