import { randomBytes } from "node:crypto";
import SignupInviteDao from "../daos/SignupInviteDao.ts";
import type { Tx } from "../database/types.ts";
import { INVITE_TTL_DAYS } from "../shared/constants.ts";
import { AppError, NotFoundError } from "../shared/errors.ts";
import AuditService from "./AuditService.ts";
import { appLink } from "./mail/templates.ts";
import type { RequestMeta } from "./security/SessionService.ts";
import { inviteDigest } from "./security/secrets.ts";
import ShopService from "./ShopService.ts";

const LIST_LIMIT = 30;
const invalidLink = () => new AppError("INVALID_INVITE", "Este link de cadastro é inválido, já foi usado ou expirou. Peça um novo.", 400);

type InviteRow = { usedAt: Date | null; expiresAt: Date };
const isOpen = (invite: InviteRow | null): invite is InviteRow => Boolean(invite && !invite.usedAt && invite.expiresAt > new Date());

/**
 * "Link de cadastro": a platform admin makes a single-use link for one
 * person, who opens a shop of their own through it. No approval (the admin
 * already chose this person) and it works with the public sign-up closed
 * (SIGNUP_ENABLED=false). The shop starts empty: its services are typed by
 * its partners, or loaded from the operator's computer with
 * `npm run shop:services:prod` (never from the admin screen).
 */
class SignupInviteService {
  /** A new link (7 days). The token is in the URL only, shown once; the database keeps its HMAC. */
  async create(adminId: string, label: string | null): Promise<{ url: string; expiresAt: string }> {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000);
    await SignupInviteDao.create({ id: inviteDigest(token), label, createdById: adminId, expiresAt });
    await AuditService.record({ userId: adminId, action: "admin.signup_invite_created", entityType: "signup_invite", metadata: { label } });
    return { url: appLink("/cadastro", token), expiresAt: expiresAt.toISOString() };
  }

  /** The latest links and where each one stands. The token itself is never shown again. */
  async list() {
    const now = new Date();
    return (await SignupInviteDao.listRecent(LIST_LIMIT)).map((i) => ({
      id: i.id,
      label: i.label,
      createdAt: i.createdAt.toISOString(),
      expiresAt: i.expiresAt.toISOString(),
      createdBy: i.createdBy?.name ?? null,
      status: i.usedAt ? ("USED" as const) : i.expiresAt <= now ? ("EXPIRED" as const) : ("OPEN" as const),
      usedAt: i.usedAt?.toISOString() ?? null,
      usedBy: i.usedBy ? { name: i.usedBy.name, email: i.usedBy.email } : null,
    }));
  }

  /** "Cancelar": the link stops working. A used link is not cancelled (the account already exists). */
  async cancel(adminId: string, id: string): Promise<void> {
    if (!(await SignupInviteDao.deleteUnused(id))) throw new NotFoundError("Link não encontrado ou já usado.");
    await AuditService.record({ userId: adminId, action: "admin.signup_invite_cancelled", entityType: "signup_invite" });
  }

  /** What /cadastro checks before showing the form: the link still works. */
  async preview(token: string, { ipAddress = null }: RequestMeta = {}): Promise<{ expiresAt: string }> {
    await ShopService.limitInviteUse(ipAddress);
    const invite = await SignupInviteDao.findById(inviteDigest(token));
    if (!isOpen(invite)) throw invalidLink();
    return { expiresAt: invite.expiresAt.toISOString() };
  }

  /** Throws unless the link is open (checked before anything else in a sign-up). */
  async assertOpen(token: string): Promise<void> {
    if (!isOpen(await SignupInviteDao.findById(inviteDigest(token)))) throw invalidLink();
  }

  /** Uses the link for the new account, inside the sign-up's transaction. */
  async claim(token: string, userId: string, options: { tx: Tx }): Promise<void> {
    if (!(await SignupInviteDao.claim(inviteDigest(token), userId, options))) throw invalidLink();
  }
}

export default new SignupInviteService();
