import { randomBytes } from "node:crypto";
import ShopDao from "../daos/ShopDao.js";
import ShopInviteDao from "../daos/ShopInviteDao.js";
import ShopMemberDao from "../daos/ShopMemberDao.js";
import UserDao from "../daos/UserDao.js";
import { withTransaction } from "../database/transaction.js";
import { INVITE_MAX_PER_IP, INVITE_TTL_DAYS, INVITE_WINDOW_MINUTES, SHOP_MAX_MEMBERS } from "../shared/constants.js";
import { AppError, ConflictError, isUniqueViolation } from "../shared/errors.js";
import AuditService from "./AuditService.js";
import logger from "./logger.js";
import { appLink } from "./mail/templates.js";
import * as mails from "./mail/templates.js";
import MailService from "./mail/MailService.js";
import RateLimitService from "./security/RateLimitService.js";
import { inviteDigest } from "./security/secrets.js";
import { keepAlive } from "../utils/keepAlive.js";

/** Same answer for unknown, used and expired invites: the token is the only secret. */
const invalidInvite = () => new AppError("INVALID_INVITE", "Este convite é inválido ou expirou. Peça um novo ao seu sócio.", 400);
const shopFull = () => new ConflictError(`A barbearia já tem ${SHOP_MAX_MEMBERS} sócios, o máximo permitido.`);
const alreadyInShop = () => new ConflictError("Você já faz parte de uma barbearia. Cada conta participa de uma só.");

/** Open: not used, not expired, and not made in a demonstration (a demo shop never takes a real person). */
const isOpen = (invite) => invite && !invite.usedAt && invite.expiresAt.getTime() > Date.now() && !invite.createdBy?.demoExpiresAt;

/**
 * "Barbearia e sócios": the shop, its partners and the invite link.
 *
 * Every partner has the same rights: anyone renames the shop, invites or
 * cancels the invite. Nobody removes another partner. What a partner sees of
 * the others is their name and when they joined — never a number.
 */
class ShopService {
  /** The requester's shop. @param {{ shopId: string, userId: string }} scope */
  async get(scope) {
    const [shop, members, invite] = await Promise.all([ShopDao.find(scope), ShopMemberDao.listActive(scope.shopId), ShopInviteDao.findOpen(scope.shopId)]);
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
  async update(scope, data) {
    await ShopDao.update(scope, data);
    return this.get(scope);
  }

  // ───── Invite ─────

  /**
   * New "convidar sócio" link, valid for INVITE_TTL_DAYS and one use. It
   * replaces the shop's previous unused link. The raw token is returned only
   * here (the database keeps its HMAC).
   */
  async createInvite(scope) {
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
  async cancelInvite(scope) {
    const { count } = await ShopInviteDao.deleteUnused(scope.shopId);
    if (count) await AuditService.record({ userId: scope.userId, shopId: scope.shopId, action: "shop.invite_cancelled", entityType: "shop", entityId: scope.shopId });
  }

  async limitInviteUse(ipAddress) {
    if (!ipAddress) return;
    await RateLimitService.hit(`invite-ip:${ipAddress}`, INVITE_MAX_PER_IP, INVITE_WINDOW_MINUTES, "Muitas tentativas com convites. Aguarde alguns minutos e tente de novo.");
  }

  /** What the invite page shows before signing up or joining: the shop's name and city. */
  async preview(token, { ipAddress = null } = {}) {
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
  async claimForSignup(token, userId, options) {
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
  async joinClaimed(userId, options) {
    const invite = await ShopInviteDao.findClaimedBy(userId, options);
    if (!invite) return null;
    if (await ShopMemberDao.hasAny(userId, options)) return null;
    return this.addMember(invite.shopId, userId, options);
  }

  /** A signed-in user without a shop opens an invite link and accepts it. */
  async join(userId, token, { ipAddress = null } = {}) {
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
  async addMember(shopId, userId, options) {
    await ShopDao.lock(shopId, options);
    if ((await ShopMemberDao.countActive(shopId, options)) >= SHOP_MAX_MEMBERS) throw shopFull();
    const others = await ShopMemberDao.listActive(shopId, options);
    await ShopMemberDao.create(shopId, userId, options);
    await AuditService.record({ userId, shopId, action: "shop.member_joined", entityType: "shop", entityId: shopId }, options);
    const [user, shop] = await Promise.all([UserDao.findById(userId, options), ShopDao.find({ shopId }, options)]);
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
  async createForApprovedUser(user, options) {
    const shop = await ShopDao.create({ name: user.pendingShopName, city: user.pendingShopCity }, options);
    await ShopMemberDao.create(shop.id, user.id, options);
    await UserDao.updateById(user.id, { pendingShopName: null, pendingShopCity: null }, options);
    await AuditService.record({ userId: user.id, shopId: shop.id, action: "shop.created", entityType: "shop", entityId: shop.id }, options);
    return shop;
  }

  sendInBackground(to, message) {
    keepAlive(MailService.send({ to, ...message }).catch((error) => logger.error("E-mail not sent", { subject: message.subject, error })));
  }
}

export default new ShopService();
