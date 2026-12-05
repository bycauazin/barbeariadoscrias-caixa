import { randomBytes } from "node:crypto";
import ShopDao from "../daos/ShopDao.ts";
import ShopMemberDao from "../daos/ShopMemberDao.ts";
import UserDao from "../daos/UserDao.ts";
import { withTransaction } from "../database/transaction.ts";
import { DEMO_EMAIL_DOMAIN, DEMO_LIFETIME_HOURS, DEMO_MAX_ACCOUNTS, DEMO_NAME, DEMO_PARTNER_NAME, DEMO_SHOP } from "../shared/constants.ts";
import { fillDemoShop } from "./demoData.ts";
import logger from "./logger.ts";
import UserService from "./UserService.ts";

const demoEmail = () => `demo-${randomBytes(9).toString("base64url").toLowerCase()}@${DEMO_EMAIL_DOMAIN}`;

/**
 * Demonstration: a fictional shop with two fictional partners, so anyone can
 * try the app from the login screen without signing up. The visitor enters as
 * the first partner and sees only what that partner would see (the other
 * partner's numbers stay hidden, as in a real shop).
 *
 * Each visitor gets their own copy (nobody sees what another visitor typed),
 * built through the same services as the real app so every rule holds. A copy
 * is deleted when the visitor leaves it or after DEMO_LIFETIME_HOURS.
 * It comes with the suggested service list and three weeks of appointments
 * for each partner, and the shop's shared bills (demoData.ts).
 */
class DemoService {
  isDemo(user: { demoExpiresAt: Date | null } | null | undefined): boolean {
    return Boolean(user?.demoExpiresAt);
  }

  /** Deletes the demo shop if `user` is a demo (leaving it: nothing of it is kept). */
  async discard(user: { id: string; demoExpiresAt: Date | null } | null | undefined): Promise<void> {
    if (!user || !this.isDemo(user)) return;
    const membership = await ShopMemberDao.findActiveByUser(user.id);
    if (membership) await UserService.deleteDemoShop(membership.shopId).catch((error) => logger.warn("Demo not discarded", { error }));
    else await UserDao.deleteById(user.id).catch(() => {}); // already gone: fine
  }

  /** Builds a new demo shop. Returns `{ userId, expiresAt }` of the visitor's partner. */
  async create(): Promise<{ userId: string; expiresAt: Date }> {
    const started = Date.now();
    const pruned = await UserService.pruneDemos(DEMO_MAX_ACCOUNTS - 1);
    if (pruned) logger.info("Old demo shops removed", { count: pruned });
    const expiresAt = new Date(Date.now() + DEMO_LIFETIME_HOURS * 3_600_000);
    const emails: [string, string] = [demoEmail(), demoEmail()];
    try {
      const userId = await this.build(emails, expiresAt);
      logger.info("Demo shop created", { ms: Date.now() - started });
      return { userId, expiresAt };
    } catch (error) {
      // Half-built: remove it rather than leave a broken demo behind.
      for (const email of emails) {
        const partial = await UserDao.findByEmail(email).catch(() => null);
        if (partial) await UserService.deleteAccount(partial.id).catch(() => {});
      }
      throw error;
    }
  }

  /** The fictional shop and its partners. Returns the visitor's user id. */
  async build([visitorEmail, partnerEmail]: [string, string], expiresAt: Date): Promise<string> {
    const password = () => randomBytes(32).toString("base64url");
    const visitor = await UserService.create({ email: visitorEmail, name: DEMO_NAME, password: password(), demoExpiresAt: expiresAt });
    const partner = await UserService.create({ email: partnerEmail, name: DEMO_PARTNER_NAME, password: password(), demoExpiresAt: expiresAt });
    await withTransaction(async (tx) => {
      const shop = await ShopDao.create({ name: DEMO_SHOP.name, city: DEMO_SHOP.city }, { tx });
      await ShopMemberDao.create(shop.id, visitor.id, { tx });
      await ShopMemberDao.create(shop.id, partner.id, { tx });
      await fillDemoShop(tx, shop, [
        { id: visitor.id, name: DEMO_NAME },
        { id: partner.id, name: DEMO_PARTNER_NAME },
      ]);
      await UserDao.updateById(visitor.id, { onboardingCompletedAt: new Date() }, { tx });
    });
    return visitor.id;
  }
}

export default new DemoService();
