import { prisma } from "../database/prisma.ts";

/**
 * Everything stored about one user, for "Baixar meus dados" (LGPD, art. 18).
 * Only what is theirs: their account, their memberships (with the shop's name),
 * their own history and the shop actions they authored. Never another
 * partner's data. Secrets are left out: password hash, 2FA key, sessions,
 * tokens, recovery codes, invite digests.
 * Each stage adds its individual tables here (filtered by user_id).
 */
class UserDataDao {
  async exportAll(userId: string) {
    const byDate = { where: { userId }, orderBy: { createdAt: "asc" as const } };
    const [user, settings, memberships, history, auditLogs, clients, appointments, tabEntries, tabPayments] = await prisma.$transaction([
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, name: true, role: true, createdAt: true, emailVerifiedAt: true, approvedAt: true, onboardingCompletedAt: true, twoFactorEnabledAt: true },
      }),
      prisma.userSettings.findUnique({ where: { userId } }),
      prisma.shopMember.findMany({
        where: { userId },
        orderBy: { joinedAt: "asc" },
        select: { joinedAt: true, leftAt: true, shop: { select: { id: true, name: true, city: true } } },
      }),
      prisma.historyAction.findMany({
        ...byDate,
        select: { id: true, scope: true, shopId: true, summary: true, changes: true, createdAt: true, undoneAt: true },
      }),
      prisma.auditLog.findMany({ ...byDate, select: { action: true, entityType: true, entityId: true, shopId: true, createdAt: true } }),
      // Individual tables: only rows whose user_id is this user.
      prisma.client.findMany({ ...byDate, select: { id: true, shopId: true, name: true, number: true, note: true, phone: true, createdAt: true } }),
      prisma.appointment.findMany({
        where: { userId },
        orderBy: [{ date: "asc" }, { time: "asc" }],
        select: {
          id: true,
          shopId: true,
          date: true,
          time: true,
          paymentMethod: true,
          splitMethod: true,
          splitCents: true,
          owedCents: true,
          totalCents: true,
          note: true,
          client: { select: { name: true, number: true } },
          items: { orderBy: { position: "asc" }, select: { name: true, priceCents: true } },
          createdAt: true,
        },
      }),
      // Livro da Pimenta: debts written straight in the book and payments received.
      prisma.tabEntry.findMany({
        where: { userId },
        orderBy: [{ date: "asc" }, { createdAt: "asc" }],
        select: { id: true, shopId: true, date: true, amountCents: true, note: true, client: { select: { name: true, number: true } }, createdAt: true },
      }),
      prisma.tabPayment.findMany({
        where: { userId },
        orderBy: [{ date: "asc" }, { time: "asc" }],
        select: { id: true, shopId: true, date: true, time: true, method: true, amountCents: true, note: true, client: { select: { name: true, number: true } }, createdAt: true },
      }),
    ]);
    return { user, settings, memberships, history, auditLogs, clients, appointments, tabEntries, tabPayments };
  }
}

export default new UserDataDao();
