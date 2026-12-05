import { prisma } from "../database/prisma.ts";
import type { Scope } from "../shared/scope.ts";

/**
 * Yes/no facts for "Primeiros passos". Only existence, never content: the
 * shop's (services, partners, invites, fixed bills) and the user's own
 * (Telegram link, appointments).
 */
class OnboardingDao {
  async facts(scope: Scope) {
    const [services, partners, invites, telegram, appointments, fixedBills] = await Promise.all([
      prisma.service.count({ where: { shopId: scope.shopId } }),
      prisma.shopMember.count({ where: { shopId: scope.shopId } }),
      prisma.shopInvite.count({ where: { shopId: scope.shopId } }),
      prisma.telegramLink.count({ where: { userId: scope.userId } }),
      prisma.appointment.count({ where: { shopId: scope.shopId, userId: scope.userId } }),
      prisma.fixedBill.count({ where: { shopId: scope.shopId } }),
    ]);
    return { services, partners, invites, telegram, appointments, fixedBills };
  }
}

export default new OnboardingDao();
