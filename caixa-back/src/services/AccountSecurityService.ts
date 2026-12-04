import type { User } from "@prisma/client";
import UserDao from "../daos/UserDao.ts";
import UserDataDao from "../daos/UserDataDao.ts";
import UserService from "./UserService.ts";
import { ConflictError, ValidationError } from "../shared/errors.ts";
import AuthService from "./AuthService.ts";
import logger from "./logger.ts";
import * as mails from "./mail/templates.ts";
import SessionService from "./security/SessionService.ts";
import TwoFactorService from "./security/TwoFactorService.ts";

/**
 * "Configurações → Segurança": signed-in devices, two-step verification,
 * downloading every stored record and deleting the account.
 */
/** The password, and the two-step code when it is on. */
type PasswordAndCode = { currentPassword: string; code?: string | undefined };

class AccountSecurityService {
  // ───── Devices ─────

  listSessions(userId: string, currentSessionId: string) {
    return SessionService.list(userId, currentSessionId);
  }

  revokeSession(userId: string, sessionId: string) {
    return SessionService.revoke(userId, sessionId);
  }

  /** Signs out every other device; returns how many. */
  async revokeOtherSessions(userId: string, currentSessionId: string) {
    return { signedOut: await SessionService.invalidateUser(userId, currentSessionId) };
  }

  // ───── Two-step verification ─────

  twoFactorStatus(userId: string) {
    return TwoFactorService.status(userId);
  }

  async startTwoFactor(userId: string, currentPassword: string) {
    const user = await UserDao.getById(userId);
    await AuthService.assertCurrentPassword(user, currentPassword);
    return TwoFactorService.setup(user);
  }

  /** Turns 2FA on, signs out the other devices (they entered without it) and warns by e-mail. */
  async enableTwoFactor(userId: string, currentSessionId: string, code: string) {
    const user = await UserDao.getById(userId);
    const result = await TwoFactorService.enable(user, code);
    await SessionService.invalidateUser(userId, currentSessionId);
    AuthService.sendInBackground(user.email, mails.twoFactorEnabled({ name: user.name }));
    return result;
  }

  async disableTwoFactor(userId: string, { currentPassword, code }: PasswordAndCode): Promise<void> {
    const user = await this.withPasswordAndCode(userId, currentPassword, code);
    if (!TwoFactorService.isEnabled(user)) throw new ConflictError("A verificação em duas etapas não está ativada.");
    await TwoFactorService.clear(userId);
    AuthService.sendInBackground(user.email, mails.twoFactorDisabled({ name: user.name }));
  }

  async regenerateRecoveryCodes(userId: string, { currentPassword, code }: { currentPassword: string; code: string }) {
    const user = await UserDao.getById(userId);
    await AuthService.assertCurrentPassword(user, currentPassword);
    return TwoFactorService.regenerateRecoveryCodes(user, code);
  }

  // ───── Your data (LGPD) ─────

  async exportData(userId: string) {
    const data = await UserDataDao.exportAll(userId);
    return {
      exportedAt: new Date().toISOString(),
      notes: "Só os seus dados: os números dos outros sócios nunca entram aqui. Valores em centavos (ex.: 3500 = R$ 35,00). Datas no formato AAAA-MM-DD.",
      ...data,
    };
  }

  /**
   * Deletes the account and everything in it, for good. Needs the password,
   * and the two-step code when it is on.
   */
  async deleteAccount(userId: string, { currentPassword, code }: PasswordAndCode): Promise<void> {
    const user = await this.withPasswordAndCode(userId, currentPassword, code);
    await UserService.deleteAccount(userId);
    logger.info("Account deleted", { userId });
    AuthService.sendInBackground(user.email, mails.accountDeleted({ name: user.name }));
  }

  /** Checks the password, then the two-step code when 2FA is on. Returns the user. */
  async withPasswordAndCode(userId: string, currentPassword: string, code: string | undefined): Promise<User> {
    const user = await UserDao.getById(userId);
    await AuthService.assertCurrentPassword(user, currentPassword);
    if (TwoFactorService.isEnabled(user)) {
      if (!code) throw new ValidationError("Informe o código do app autenticador.", { code: "Informe o código do app autenticador." });
      const method = await TwoFactorService.verify(user, code);
      if (method === "recovery") await AuthService.notifyRecoveryCodeUsed(user);
    }
    return user;
  }
}

export default new AccountSecurityService();
