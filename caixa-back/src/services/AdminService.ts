import ShopDao from "../daos/ShopDao.ts";
import UserDao from "../daos/UserDao.ts";
import { withTransaction } from "../database/transaction.ts";
import { ConflictError, NotFoundError } from "../shared/errors.ts";
import AuditService from "./AuditService.ts";
import AuthService from "./AuthService.ts";
import logger from "./logger.ts";
import * as mails from "./mail/templates.ts";
import ShopService from "./ShopService.ts";
import UserService from "./UserService.ts";

const notFound = () => new NotFoundError("Usuário não encontrado.");

/**
 * "Configurações → Admin da plataforma" (platform admins only): who has an
 * account, which shops exist, letting new shops in and removing accounts.
 * The admin sees names, e-mails and cities — never an amount. Demo accounts
 * and shops are not listed.
 */
class AdminService {
  async listUsers() {
    const users = await UserDao.listReal();
    return users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      createdAt: u.createdAt,
      emailVerified: Boolean(u.emailVerifiedAt),
      approvedAt: u.approvedAt,
      twoFactorEnabled: Boolean(u.twoFactorEnabledAt),
      shop: u.memberships[0]?.shop ?? null,
      pendingShop: u.pendingShopName ? { name: u.pendingShopName, city: u.pendingShopCity } : null,
    }));
  }

  async listShops() {
    const shops = await ShopDao.listForAdmin();
    return shops.map((s) => ({
      id: s.id,
      name: s.name,
      city: s.city,
      createdAt: s.createdAt,
      members: s.members.map((m) => ({ id: m.user.id, name: m.user.name, email: m.user.email, joinedAt: m.joinedAt })),
    }));
  }

  /** Lets a waiting account in, creates the shop it asked for and tells its owner by e-mail. */
  async approve(adminId: string, userId: string): Promise<void> {
    const { user, shop } = await withTransaction(async (tx) => {
      const approved = await UserDao.approve(userId, { tx });
      if (!approved) {
        const existing = await UserDao.findById(userId, { tx });
        if (!existing || existing.demoExpiresAt) throw notFound();
        throw new ConflictError("Esta conta já está liberada.");
      }
      const created = approved.pendingShopName ? await ShopService.createForApprovedUser(approved, { tx }) : null;
      await AuditService.record({ userId: adminId, action: "admin.user_approved", entityType: "user", entityId: approved.id, metadata: { email: approved.email, shopId: created?.id ?? null } }, { tx });
      return { user: approved, shop: created };
    });
    logger.info("User approved", { userId: user.id, by: adminId });
    AuthService.sendInBackground(user.email, mails.accountApproved({ name: user.name, shopName: shop?.name ?? null }));
  }

  /**
   * Deletes someone else's account and everything that is only theirs
   * (refusing a sign-up or removing an account). Never yourself nor another admin.
   */
  async remove(adminId: string, userId: string): Promise<void> {
    const user = await UserDao.findById(userId);
    if (!user || user.demoExpiresAt) throw notFound();
    if (user.id === adminId) throw new ConflictError("Para excluir a sua própria conta, use Configurações → Meus dados.");
    if (user.role === "ADMIN") throw new ConflictError("Contas de administrador não podem ser excluídas por aqui.");
    await UserService.deleteAccount(user.id);
    await AuditService.record({ userId: adminId, action: "admin.user_deleted", entityType: "user", entityId: user.id, metadata: { email: user.email, approved: Boolean(user.approvedAt) } });
    logger.info("User deleted by admin", { userId: user.id, by: adminId });
  }
}

export default new AdminService();
