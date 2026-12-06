import type { User } from "@prisma/client";
import { env } from "../config/env.ts";
import LoginAttemptDao from "../daos/LoginAttemptDao.ts";
import RecoveryCodeDao from "../daos/RecoveryCodeDao.ts";
import UserDao from "../daos/UserDao.ts";
import { withTransaction } from "../database/transaction.ts";
import type { Tx } from "../database/types.ts";
import type { Validated } from "../forms/BaseForm.ts";
import type Login from "../forms/auth/Login.ts";
import type LoginTwoFactor from "../forms/auth/LoginTwoFactor.ts";
import type Register from "../forms/auth/Register.ts";
import type ResetPassword from "../forms/auth/ResetPassword.ts";
import type UpdateProfile from "../forms/auth/UpdateProfile.ts";
import { AppError, ConflictError, ForbiddenError, isUniqueViolation, RateLimitError, ValidationError } from "../shared/errors.ts";
import {
  DEMO_MAX_PER_IP,
  DEMO_WINDOW_MINUTES,
  EMAIL_ACTION_MAX_PER_ADDRESS,
  EMAIL_ACTION_MAX_PER_IP,
  EMAIL_ACTION_WINDOW_MINUTES,
  EMAIL_CHANGE_TTL_MINUTES,
  EMAIL_VERIFY_TTL_MINUTES,
  LOGIN_MAX_FAILURES_PER_EMAIL,
  LOGIN_MAX_FAILURES_PER_IP,
  LOGIN_WINDOW_MINUTES,
  PASSWORD_RESET_TTL_MINUTES,
  SIGNUP_MAX_PER_IP,
  SIGNUP_WINDOW_MINUTES,
  TWO_FACTOR_LOGIN_TTL_MINUTES,
  isDemoEmail,
} from "../shared/constants.ts";
import { keepAlive } from "../utils/keepAlive.ts";
import AuditService from "./AuditService.ts";
import ShopMemberDao from "../daos/ShopMemberDao.ts";
import DemoService from "./DemoService.ts";
import logger from "./logger.ts";
import MailService from "./mail/MailService.ts";
import * as mails from "./mail/templates.ts";
import AuthTokenService from "./security/AuthTokenService.ts";
import PasswordService from "./security/PasswordService.ts";
import RateLimitService from "./security/RateLimitService.ts";
import SessionService, { type RequestMeta, type SessionUser, type ValidatedSession } from "./security/SessionService.ts";
import TwoFactorService from "./security/TwoFactorService.ts";
import ShopService from "./ShopService.ts";
import SignupInviteService from "./SignupInviteService.ts";
import UserService from "./UserService.ts";

const invalidCredentials = () => new AppError("INVALID_CREDENTIALS", "E-mail ou senha incorretos.", 401);
/** The signed-in user as the screens get it. */
export type PublicUser = Awaited<ReturnType<AuthService["publicUser"]>>;
/** A new session: the cookie's token, when it ends and the user. */
export type SignedIn = { token: string; expiresAt: Date; user: PublicUser };

const expiredTicket = () => new AppError("TWO_FACTOR_EXPIRED", "A verificação expirou. Entre de novo com e-mail e senha.", 401);

class AuthService {
  /**
   * Fields safe to send to the client, with the user's shop (null when they
   * have none yet: the app shows "entrar com um convite").
   */
  async publicUser(user: SessionUser | User) {
    const membership = await ShopMemberDao.findActiveByUser(user.id);
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      onboardingCompletedAt: user.onboardingCompletedAt,
      twoFactorEnabled: Boolean(user.twoFactorEnabledAt),
      /** A demonstration account (fictional shop, one per visitor, opened from the login screen). */
      demo: Boolean(user.demoExpiresAt),
      shop: membership ? { id: membership.shop.id, name: membership.shop.name, city: membership.shop.city } : null,
    };
  }

  /** What the login screen needs to know before anyone signs in. */
  options() {
    return { signupEnabled: env.SIGNUP_ENABLED, demoEnabled: true };
  }

  /** Throws 429 after too many failures for this e-mail or IP in the window. */
  async assertNotRateLimited(email: string, ipAddress: string | null): Promise<void> {
    const since = new Date(Date.now() - LOGIN_WINDOW_MINUTES * 60_000);
    const [byEmail, byIp] = await Promise.all([
      LoginAttemptDao.countFailuresByIdentifier(email, since),
      ipAddress ? LoginAttemptDao.countFailuresByIp(ipAddress, since) : 0,
    ]);
    if (byEmail >= LOGIN_MAX_FAILURES_PER_EMAIL || byIp >= LOGIN_MAX_FAILURES_PER_IP) {
      throw new RateLimitError(`Muitas tentativas de login. Aguarde ${LOGIN_WINDOW_MINUTES} minutos e tente novamente.`, LOGIN_WINDOW_MINUTES * 60);
    }
  }

  async recordAttempt(email: string, ipAddress: string | null, success: boolean): Promise<void> {
    await LoginAttemptDao.create({ identifier: email, ipAddress, success });
    // Housekeeping: attempts older than a day are no longer useful.
    if (Math.random() < 0.05) await LoginAttemptDao.deleteOlderThan(new Date(Date.now() - 86_400_000));
  }

  /** Limits actions that send e-mails: per address and per IP. */
  async limitEmailAction(action: string, email: string, ipAddress: string | null): Promise<void> {
    const message = `Muitos pedidos seguidos. Aguarde ${EMAIL_ACTION_WINDOW_MINUTES} minutos e tente novamente.`;
    if (ipAddress) await RateLimitService.hit(`${action}-ip:${ipAddress}`, EMAIL_ACTION_MAX_PER_IP, EMAIL_ACTION_WINDOW_MINUTES, message);
    await RateLimitService.hit(`${action}:${email}`, EMAIL_ACTION_MAX_PER_ADDRESS, EMAIL_ACTION_WINDOW_MINUTES, message);
  }

  async login({ email, password }: Validated<typeof Login>["body"], meta: RequestMeta): Promise<SignedIn | { twoFactorRequired: true; ticket: string }> {
    const ipAddress = meta.ipAddress ?? null;
    await this.assertNotRateLimited(email, ipAddress);

    // Demonstration accounts never sign in with a password (only from "Ver demonstração").
    const found = isDemoEmail(email) ? null : await UserDao.findByEmail(email);
    const user = found?.demoExpiresAt ? null : found;
    const { valid, needsRehash } = user
      ? await PasswordService.check(user.passwordHash, password)
      : { ...(await PasswordService.check(await PasswordService.dummyHash(), password)), valid: false };

    if (!user || !valid) {
      await this.recordAttempt(email, ipAddress, false);
      throw invalidCredentials();
    }
    await this.recordAttempt(email, ipAddress, true);
    // Password saved before AUTH_SECRET existed: store it again with the pepper.
    if (needsRehash) await UserDao.updateById(user.id, { passwordHash: await PasswordService.hash(password) });
    // Only said after the right password, so it reveals nothing to strangers.
    if (!user.emailVerifiedAt) {
      throw new AppError("EMAIL_NOT_VERIFIED", "Confirme seu e-mail para entrar. Procure o link que enviamos quando você criou a conta.", 403);
    }
    if (!user.approvedAt) {
      throw new AppError("ACCOUNT_PENDING", "Sua conta está aguardando liberação. Você recebe um e-mail assim que ela for aprovada.", 403);
    }
    // Two-step verification: no session yet, only a short-lived ticket for the code step.
    if (TwoFactorService.isEnabled(user)) {
      const ticket = await AuthTokenService.issue(user.id, "TWO_FACTOR_LOGIN", TWO_FACTOR_LOGIN_TTL_MINUTES);
      return { twoFactorRequired: true as const, ticket };
    }
    const session = await SessionService.create(user.id, meta);
    return { ...session, user: await this.publicUser(user) };
  }

  /**
   * Second step of the login when two-step verification is on: the ticket
   * from the first step plus a code from the app (or a recovery code). A
   * wrong code keeps the ticket, so the person can type it again.
   */
  async loginTwoFactor({ ticket, code }: Validated<typeof LoginTwoFactor>["body"], meta: RequestMeta): Promise<SignedIn> {
    const record = await AuthTokenService.peek(ticket, "TWO_FACTOR_LOGIN", expiredTicket);
    const user = await UserDao.findById(record.userId);
    if (!user || !TwoFactorService.isEnabled(user)) throw expiredTicket();
    const method = await TwoFactorService.verify(user, code);
    try {
      await AuthTokenService.consume(ticket, "TWO_FACTOR_LOGIN");
    } catch {
      throw expiredTicket(); // used by a request at the same time
    }
    if (method === "recovery") await this.notifyRecoveryCodeUsed(user);
    const session = await SessionService.create(user.id, meta);
    return { ...session, user: await this.publicUser(user) };
  }

  async notifyRecoveryCodeUsed(user: { id: string; email: string; name: string }): Promise<void> {
    const left = await RecoveryCodeDao.countByUser(user.id);
    this.sendInBackground(user.email, mails.recoveryCodeUsed({ name: user.name, left }));
  }

  /** Ends this session. Leaving a demonstration account deletes it. */
  async logout(sessionId: string, user: SessionUser): Promise<void> {
    await SessionService.invalidate(sessionId);
    await DemoService.discard(user);
  }

  /**
   * "Ver demonstração" on the login screen: builds a demo account just for
   * this visitor and signs this device in to it. Whoever was signed in on
   * this device is signed out first.
   */
  async openDemo(currentAuth: ValidatedSession | null | undefined, meta: RequestMeta): Promise<SignedIn> {
    if (meta.ipAddress) {
      await RateLimitService.hit(`demo-ip:${meta.ipAddress}`, DEMO_MAX_PER_IP, DEMO_WINDOW_MINUTES, "Muitas demonstrações abertas daqui. Tente de novo mais tarde.");
    }
    if (currentAuth) await this.logout(currentAuth.sessionId, currentAuth.user);
    const { userId, expiresAt } = await DemoService.create();
    const session = await SessionService.create(userId, meta, { until: expiresAt });
    return { ...session, user: await this.publicUser(await UserDao.getById(userId)) };
  }

  /**
   * Public sign-up. The answer is the same whether the e-mail is new or
   * already registered (no way to find out who has an account): a new address
   * gets a confirmation link, a known one gets a "you already have an account" note.
   *
   * Two ways in:
   * - a new shop (`shopName`, `shopCity`): waits for the platform admin, who
   *   sees the shop's name; the shop is created on approval;
   * - an invite (`inviteToken`): no approval (a partner vouched for this
   *   person). The invite is reserved now and the partner joins the shop when
   *   the e-mail is confirmed. An invalid invite is said openly: the token is
   *   the secret, not the e-mail.
   * - a platform admin's "link de cadastro" (`signupToken`) with the shop's
   *   name and city: no approval; the shop is created when the e-mail is confirmed.
   * With SIGNUP_ENABLED=false only the two links still work.
   */
  async register({ name, email, password, inviteToken, signupToken, shopName, shopCity }: Validated<typeof Register>["body"], { ipAddress = null }: RequestMeta = {}): Promise<{ email: string }> {
    if (!env.SIGNUP_ENABLED && !inviteToken && !signupToken) throw new ForbiddenError("O cadastro está fechado no momento.");
    if (ipAddress) {
      await RateLimitService.hit(`register-ip:${ipAddress}`, SIGNUP_MAX_PER_IP, SIGNUP_WINDOW_MINUTES, "Muitos cadastros feitos daqui. Tente de novo mais tarde.");
    }
    await RateLimitService.hit(`register:${email}`, EMAIL_ACTION_MAX_PER_ADDRESS, EMAIL_ACTION_WINDOW_MINUTES, `Muitos pedidos seguidos. Aguarde ${EMAIL_ACTION_WINDOW_MINUTES} minutos e tente novamente.`);
    if (inviteToken) await ShopService.preview(inviteToken, { ipAddress }); // a bad invite fails before anything else
    if (signupToken) {
      await ShopService.limitInviteUse(ipAddress);
      await SignupInviteService.assertOpen(signupToken);
    }

    if (isDemoEmail(email)) return { email };
    const existing = await UserDao.findByEmail(email);
    if (existing) {
      await PasswordService.hash(password); // same time as a real sign-up
      this.sendInBackground(email, mails.accountExists({ name: existing.name }));
      return { email };
    }

    let user;
    try {
      user = inviteToken
        ? await UserService.create({ email, name, password, verified: false, approved: true }, (tx, created) => ShopService.claimForSignup(inviteToken, created.id, { tx }))
        : signupToken
          ? await UserService.create({ email, name, password, verified: false, approved: true, pendingShop: { name: shopName, city: shopCity } }, (tx, created) =>
              SignupInviteService.claim(signupToken, created.id, { tx }),
            )
          : await UserService.create({ email, name, password, verified: false, approved: false, pendingShop: { name: shopName, city: shopCity } });
    } catch (error) {
      // Two sign-ups for the same address at once: answer like any other.
      if (error instanceof ConflictError && error.message.startsWith("Já existe um usuário")) return { email };
      throw error;
    }
    const token = await AuthTokenService.issue(user.id, "EMAIL_VERIFY", EMAIL_VERIFY_TTL_MINUTES);
    this.sendInBackground(email, mails.verifyEmail({ name: user.name, token }));
    return { email };
  }

  /**
   * Opens the confirmation link. After an invite sign-up the person becomes a
   * partner of the shop now. A new shop still waiting for approval makes the
   * platform admins get an e-mail. Returns `{ pendingApproval }`.
   */
  async verifyEmail(token: string): Promise<{ pendingApproval: boolean }> {
    const user = await withTransaction(async (tx) => {
      const record = await AuthTokenService.consume(token, "EMAIL_VERIFY", { tx });
      const current = await UserDao.getById(record.userId, { tx });
      const firstTime = !current.emailVerifiedAt;
      if (firstTime) await UserDao.updateById(current.id, { emailVerifiedAt: new Date() }, { tx });
      await AuditService.record({ userId: current.id, action: "auth.email_verified", entityType: "user", entityId: current.id }, { tx });
      // Only the first confirmation turns the invite (or the link de cadastro) into a membership.
      if (firstTime && current.approvedAt) await this.finishLinkSignup(current, { tx });
      return current;
    });
    if (user.approvedAt) return { pendingApproval: false };
    for (const admin of await UserDao.listAdmins()) {
      this.sendInBackground(
        admin.email,
        mails.approvalRequested({ name: admin.name, applicantName: user.name, applicantEmail: user.email, shopName: user.pendingShopName, shopCity: user.pendingShopCity }),
      );
    }
    return { pendingApproval: true };
  }

  /**
   * The e-mail of an invite sign-up was just proved (confirmation link or
   * password reset by e-mail): the person becomes a partner of the shop whose
   * invite they reserved. A full shop must not block it: they sign in without one.
   */
  async finishLinkSignup(user: User, options: { tx: Tx }): Promise<void> {
    // A "link de cadastro" asked for a shop of its own (approved already): it is created now.
    if (user.pendingShopName) await ShopService.createForApprovedUser(user, options);
    else await this.joinInvitedShop(user.id, options);
  }

  async joinInvitedShop(userId: string, options: { tx: Tx }): Promise<void> {
    const full = await ShopService.joinClaimed(userId, options).then(
      () => false,
      (error: unknown) => (error instanceof ConflictError ? true : Promise.reject(error)),
    );
    if (full) logger.warn("Invite not turned into a membership (shop full)", { userId });
  }

  /** Sends a new confirmation link. Same answer whatever the e-mail is. */
  async resendVerification(email: string, { ipAddress = null }: RequestMeta = {}): Promise<void> {
    await this.limitEmailAction("verify", email, ipAddress);
    const user = await UserDao.findByEmail(email);
    if (!user || user.emailVerifiedAt) return;
    const token = await AuthTokenService.issue(user.id, "EMAIL_VERIFY", EMAIL_VERIFY_TTL_MINUTES);
    this.sendInBackground(email, mails.verifyEmail({ name: user.name, token }));
  }

  /** "Esqueci minha senha": e-mails a reset link if the account exists. Same answer either way. */
  async forgotPassword(email: string, { ipAddress = null }: RequestMeta = {}): Promise<void> {
    await this.limitEmailAction("reset", email, ipAddress);
    const user = isDemoEmail(email) ? null : await UserDao.findByEmail(email);
    if (!user || user.demoExpiresAt) return;
    const token = await AuthTokenService.issue(user.id, "PASSWORD_RESET", PASSWORD_RESET_TTL_MINUTES);
    this.sendInBackground(email, mails.resetPassword({ name: user.name, token }));
  }

  /**
   * Sets a new password from the e-mail link. Signs out every device and
   * cancels other links; the e-mail counts as confirmed (the link proved it).
   */
  async resetPassword({ token, password }: Validated<typeof ResetPassword>["body"]): Promise<void> {
    const passwordHash = await PasswordService.hash(password);
    const user = await withTransaction(async (tx) => {
      const record = await AuthTokenService.consume(token, "PASSWORD_RESET", { tx });
      const current = await UserDao.getById(record.userId, { tx });
      await UserDao.updateById(current.id, { passwordHash, emailVerifiedAt: current.emailVerifiedAt ?? new Date() }, { tx });
      // The link proved the e-mail: an invite sign-up that never opened the confirmation joins its shop now.
      if (!current.emailVerifiedAt && current.approvedAt) await this.finishLinkSignup(current, { tx });
      await AuthTokenService.revokeAll(current.id, "PASSWORD_RESET", { tx });
      await AuditService.record({ userId: current.id, action: "auth.password_reset", entityType: "user", entityId: current.id }, { tx });
      return current;
    });
    await SessionService.invalidateUser(user.id);
    this.sendInBackground(user.email, mails.passwordChanged({ name: user.name }));
  }

  async updateProfile(userId: string, { name, onboardingCompleted }: Validated<typeof UpdateProfile>["body"]) {
    const data: { name?: string; onboardingCompletedAt?: Date | null } = {};
    if (name !== undefined) data.name = name;
    if (onboardingCompleted !== undefined) data.onboardingCompletedAt = onboardingCompleted ? new Date() : null;
    return this.publicUser(await UserDao.updateById(userId, data));
  }

  /** Throws a field error when the current password is wrong. */
  async assertCurrentPassword(user: Pick<User, "passwordHash">, currentPassword: string): Promise<void> {
    const { valid } = await PasswordService.check(user.passwordHash, currentPassword);
    if (!valid) throw new ValidationError("Senha atual incorreta.", { currentPassword: "Senha atual incorreta." });
  }

  /** Changes the password and signs out every other device. */
  async changePassword({ userId, sessionId, currentPassword, newPassword }: { userId: string; sessionId: string; currentPassword: string; newPassword: string }) {
    const user = await UserDao.getById(userId);
    await this.assertCurrentPassword(user, currentPassword);
    const passwordHash = await PasswordService.hash(newPassword);
    await withTransaction(async (tx) => {
      await UserDao.updateById(userId, { passwordHash }, { tx });
      await AuditService.record({ userId, action: "auth.password_changed", entityType: "user", entityId: userId }, { tx });
    });
    const otherSessionsSignedOut = await SessionService.invalidateUser(userId, sessionId);
    return { otherSessionsSignedOut };
  }

  /**
   * Asks to change the login e-mail: needs the current password; a link goes
   * to the new address (the change only happens when it is opened) and a
   * warning goes to the current one. Same answer if the new address is taken.
   */
  async requestEmailChange({ userId, currentPassword, newEmail }: { userId: string; currentPassword: string; newEmail: string }) {
    const user = await UserDao.getById(userId);
    await this.assertCurrentPassword(user, currentPassword);
    if (newEmail === user.email) throw new ValidationError("Este já é o seu e-mail.", { newEmail: "Este já é o seu e-mail." });
    await RateLimitService.hit(`email-change:${userId}`, EMAIL_ACTION_MAX_PER_ADDRESS, EMAIL_ACTION_WINDOW_MINUTES, `Muitos pedidos seguidos. Aguarde ${EMAIL_ACTION_WINDOW_MINUTES} minutos e tente novamente.`);

    const taken = await UserDao.findByEmail(newEmail);
    if (taken) {
      this.sendInBackground(newEmail, mails.accountExists({ name: taken.name }));
    } else {
      const token = await AuthTokenService.issue(userId, "EMAIL_CHANGE", EMAIL_CHANGE_TTL_MINUTES, { newEmail });
      this.sendInBackground(newEmail, mails.confirmNewEmail({ name: user.name, token }));
    }
    this.sendInBackground(user.email, mails.emailChangeRequested({ name: user.name, newEmail }));
    return { pendingEmail: newEmail };
  }

  /** Opens the link sent to the new address: it becomes the login e-mail. */
  async confirmEmailChange(token: string): Promise<void> {
    try {
      await withTransaction(async (tx) => {
        const record = await AuthTokenService.consume(token, "EMAIL_CHANGE", { tx });
        // Every EMAIL_CHANGE link is issued with the new address.
        if (!record.newEmail) throw new Error("E-mail change link without the new address.");
        await UserDao.updateById(record.userId, { email: record.newEmail, emailVerifiedAt: new Date() }, { tx });
        await AuditService.record({ userId: record.userId, action: "auth.email_changed", entityType: "user", entityId: record.userId }, { tx });
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictError("Esse e-mail passou a ser usado por outra conta. Escolha outro.");
      throw error;
    }
  }

  /**
   * Sends without waiting. Talking to the e-mail server takes about a second,
   * so waiting would make the answer slower when the account exists, and the
   * response time alone would tell a stranger who has an account. A failure
   * is only logged; the person can ask again ("reenviar", "esqueci a senha").
   */
  sendInBackground(to: string, message: mails.MailContent): void {
    const sending = MailService.send({ to, ...message }).catch((error) => {
      logger.error("E-mail not sent", { subject: message.subject, error });
    });
    keepAlive(sending);
  }
}

export default new AuthService();
