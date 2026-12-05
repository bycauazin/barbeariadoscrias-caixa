import { randomBytes } from "node:crypto";
import type { Prisma, Shop, User } from "@prisma/client";
import ShopDao from "../daos/ShopDao.ts";
import ShopInviteDao from "../daos/ShopInviteDao.ts";
import ShopMemberDao from "../daos/ShopMemberDao.ts";
import UserDao from "../daos/UserDao.ts";
import { withTransaction } from "../database/transaction.ts";
import type { DaoOptions, Tx } from "../database/types.ts";
import type { RequestMeta } from "./security/SessionService.ts";
import type { Scope } from "../shared/scope.ts";
import { INVITE_MAX_PER_IP, INVITE_TTL_DAYS, INVITE_WINDOW_MINUTES, SHOP_MAX_MEMBERS } from "../shared/constants.ts";
import { AppError, ConflictError, isUniqueViolation } from "../shared/errors.ts";
import AuditService from "./AuditService.ts";
import TelegramDao from "../daos/TelegramDao.ts";
import SharedBillsService from "./SharedBillsService.ts";
import { unsettled } from "./UserService.ts";
import logger from "./logger.ts";
import { appLink } from "./mail/templates.ts";
import * as mails from "./mail/templates.ts";
import MailService from "./mail/MailService.ts";
import RateLimitService from "./security/RateLimitService.ts";
import { inviteDigest } from "./security/secrets.ts";
import { keepAlive } from "../utils/keepAlive.ts";

/** Same answer for unknown, used and expired invites: the token is the only secret. */
const invalidInvite = () => new AppError("INVALID_INVITE", "Este convite é inválido ou expirou. Peça um novo ao seu sócio.", 400);
const shopFull = () => new ConflictError(`A barbearia já tem ${SHOP_MAX_MEMBERS} sócios, o máximo permitido.`);
const alreadyInShop = () => new ConflictError("Você já faz parte de uma barbearia. Cada conta participa de uma só.");

/** Open: not used, not expired, and not made in a demonstration (a demo shop never takes a real person). */
type InviteState = { usedAt: Date | null; expiresAt: Date; createdBy?: { demoExpiresAt: Date | null } | null };
const isOpen = <I extends InviteState>(invite: I | null): invite is I =>
  Boolean(invite && !invite.usedAt && invite.expiresAt.getTime() > Date.now() && !invite.createdBy?.demoExpiresAt);

/** The member's own shop: it exists while they are in it. */
const mustExist = (shop: Shop | null): Shop => {
  if (!shop) throw new Error("Shop not found.");
  return shop;
};

/**
 * "Barbearia e sócios": the shop, its partners and the invite link.
 *
 * Every partner has the same rights: anyone renames the shop, invites or
 * cancels the invite. Nobody removes another partner. What a partner sees of
 * the others is their name and when they joined — never a number.
 */
class ShopService {
  /** The requester's shop. */
  async get(scope: Scope) {
    const [found, members, invite] = await Promise.all([ShopDao.find(scope), ShopMemberDao.listActive(scope.shopId), ShopInviteDao.findOpen(scope.shopId)]);
    const shop = mustExist(found);
    return {
      id: shop.id,
      name: shop.name,
      city: shop.city,
      timezone: shop.timezone,
      maxMembers: SHOP_MAX_MEMBERS,
      members: members.map((m) => ({ id: m.user.id, name: m.user.name, joinedAt: m.joinedAt.toISOString(), isMe: m.user.id === scope.userId })),
      invite: invite ? { expiresAt: invite.expiresAt.toISOString(), createdAt: invite.createdAt.toISOString(), createdByName: invite.createdBy?.name ?? null } : null,
    };
  }

  /** Renames the shop or changes its city (goes to the shop's history: every partner sees it). */
  async update(scope: Scope, data: Prisma.ShopUpdateInput) {
    await ShopDao.update(scope, data);
    return this.get(scope);
  }

  // ───── Invite ─────

  /**
   * New "convidar sócio" link, valid for INVITE_TTL_DAYS and one use. It
   * replaces the shop's previous unused link. The raw token is returned only
   * here (the database keeps its HMAC).
   */
  async createInvite(scope: Scope): Promise<{ url: string; expiresAt: string }> {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000);
    await withTransaction(async (tx) => {
      await ShopDao.lock(scope.shopId, { tx });
      if ((await ShopMemberDao.countActive(scope.shopId, { tx })) >= SHOP_MAX_MEMBERS) throw shopFull();
      await ShopInviteDao.deleteUnused(scope.shopId, { tx });
      await ShopInviteDao.create({ id: inviteDigest(token), shopId: scope.shopId, createdById: scope.userId, expiresAt }, { tx });
      await AuditService.record({ userId: scope.userId, shopId: scope.shopId, action: "shop.invite_created", entityType: "shop", entityId: scope.shopId }, { tx });
    });
    return { url: appLink("/convite", token), expiresAt: expiresAt.toISOString() };
  }

  /** "Cancelar convite": the open link stops working. */
  async cancelInvite(scope: Scope): Promise<void> {
    const { count } = await ShopInviteDao.deleteUnused(scope.shopId);
    if (count) await AuditService.record({ userId: scope.userId, shopId: scope.shopId, action: "shop.invite_cancelled", entityType: "shop", entityId: scope.shopId });
  }

  async limitInviteUse(ipAddress: string | null | undefined): Promise<void> {
    if (!ipAddress) return;
    await RateLimitService.hit(`invite-ip:${ipAddress}`, INVITE_MAX_PER_IP, INVITE_WINDOW_MINUTES, "Muitas tentativas com convites. Aguarde alguns minutos e tente de novo.");
  }

  /** What the invite page shows before signing up or joining: the shop's name and city. */
  async preview(token: string, { ipAddress = null }: RequestMeta = {}): Promise<{ shopName: string; shopCity: string }> {
    await this.limitInviteUse(ipAddress);
    const invite = await ShopInviteDao.findById(inviteDigest(token));
    if (!isOpen(invite)) throw invalidInvite();
    return { shopName: invite.shop.name, shopCity: invite.shop.city };
  }

  /**
   * Sign-up through an invite: reserves the invite for the new account in the
   * sign-up's transaction. The partner joins when the e-mail is confirmed
   * (`joinClaimed`), so an address nobody confirms never shows up as a partner.
   */
  async claimForSignup(token: string, userId: string, options: { tx: Tx }) {
    const id = inviteDigest(token);
    const invite = await ShopInviteDao.findById(id, options);
    if (!isOpen(invite)) throw invalidInvite();
    await ShopDao.lock(invite.shopId, options);
    if ((await ShopMemberDao.countActive(invite.shopId, options)) >= SHOP_MAX_MEMBERS) throw shopFull();
    if (!(await ShopInviteDao.claim(id, userId, options))) throw invalidInvite();
    return invite.shop;
  }

  /**
   * E-mail confirmed after an invite sign-up: becomes a partner. Returns the
   * shop, or null when there is none to join. Only for an account that was
   * never a partner anywhere: an invite already turned into a membership (or
   * one used with "entrar com convite") never brings someone back after they
   * left.
   */
  async joinClaimed(userId: string, options: { tx: Tx }) {
    const invite = await ShopInviteDao.findClaimedBy(userId, options);
    if (!invite) return null;
    if (await ShopMemberDao.hasAny(userId, options)) return null;
    return this.addMember(invite.shopId, userId, options);
  }

  /** A signed-in user without a shop opens an invite link and accepts it. */
  async join(userId: string, token: string, { ipAddress = null }: RequestMeta = {}) {
    await this.limitInviteUse(ipAddress);
    const id = inviteDigest(token);
    try {
      return await withTransaction(async (tx) => {
        if (await ShopMemberDao.findActiveByUser(userId, { tx })) throw alreadyInShop();
        const invite = await ShopInviteDao.findById(id, { tx });
        if (!isOpen(invite)) throw invalidInvite();
        if (!(await ShopInviteDao.claim(id, userId, { tx }))) throw invalidInvite();
        return this.addMember(invite.shopId, userId, { tx });
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw alreadyInShop(); // joined another shop at the same moment
      throw error;
    }
  }

  /** Adds the partner (one at a time per shop, under the shop's row lock) and tells the others. */
  async addMember(shopId: string, userId: string, options: { tx: Tx }): Promise<{ id: string; name: string; city: string }> {
    await ShopDao.lock(shopId, options);
    if ((await ShopMemberDao.countActive(shopId, options)) >= SHOP_MAX_MEMBERS) throw shopFull();
    const others = await ShopMemberDao.listActive(shopId, options);
    await ShopMemberDao.create(shopId, userId, options);
    await AuditService.record({ userId, shopId, action: "shop.member_joined", entityType: "shop", entityId: shopId }, options);
    const [user, found] = await Promise.all([UserDao.getById(userId, options), ShopDao.find({ shopId }, options)]);
    const shop = mustExist(found);
    for (const other of others) {
      const to = await UserDao.findById(other.user.id, options);
      if (to && !to.demoExpiresAt) this.sendInBackground(to.email, mails.partnerJoined({ name: to.name, partnerName: user.name, shopName: shop.name }));
    }
    return { id: shop.id, name: shop.name, city: shop.city };
  }

  /**
   * Platform admin approved a new shop's sign-up: the shop is created with the
   * applicant as its first partner.
   */
  async createForApprovedUser(user: User, options: DaoOptions): Promise<Shop> {
    // Called only for a sign-up that asked for a shop (name and city were required then).
    if (!user.pendingShopName || !user.pendingShopCity) throw new Error("Approved user without the shop they asked for.");
    const shop = await ShopDao.create({ name: user.pendingShopName, city: user.pendingShopCity }, options);
    await ShopMemberDao.create(shop.id, user.id, options);
    await UserDao.updateById(user.id, { pendingShopName: null, pendingShopCity: null }, options);
    await AuditService.record({ userId: user.id, shopId: shop.id, action: "shop.created", entityType: "shop", entityId: shop.id }, options);
    return shop;
  }

  /**
   * "Sair da barbearia": only with the balance between partners at zero.
   * The partner's own appointments stay with the shop they were made in (no
   * one else sees them). The last partner to leave takes the shop with them.
   */
  async leave(scope: Scope): Promise<void> {
    await withTransaction(async (tx) => {
      await ShopDao.lock(scope.shopId, { tx });
      if ((await SharedBillsService.myNet(scope, tx)) !== 0) throw unsettled();
      const { count } = await ShopMemberDao.leave(scope.shopId, scope.userId, { tx });
      if (count !== 1) throw new ConflictError("Você não faz mais parte desta barbearia.");
      await TelegramDao.deleteAllDrafts(scope.userId, { tx });
      await AuditService.record({ userId: scope.userId, shopId: scope.shopId, action: "shop.member_left", entityType: "shop", entityId: scope.shopId }, { tx });
      if ((await ShopMemberDao.countActive(scope.shopId, { tx })) === 0) await ShopDao.deleteById(scope.shopId, { tx });
    });
  }

  sendInBackground(to: string, message: mails.MailContent): void {
    keepAlive(MailService.send({ to, ...message }).catch((error) => logger.error("E-mail not sent", { subject: message.subject, error })));
  }
}

export default new ShopService();
