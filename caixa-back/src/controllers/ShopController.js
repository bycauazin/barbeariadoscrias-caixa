import ShopService from "../services/ShopService.js";
import { BaseController } from "./BaseController.js";

/** "Barbearia e sócios": the shop, its partners, the invite link, and joining with an invite. */
class ShopController extends BaseController {
  get routes() {
    return {
      shop: "/shop",
      invite: "/shop/invite",
      join: "/shop/join",
      invitePreview: "/invites/preview",
    };
  }

  meta(req) {
    return { ipAddress: req.ip ?? null };
  }

  get() {
    return async (req, res) => this.ok(res, await ShopService.get(this.scope(req)));
  }

  update() {
    return async (req, res) => this.ok(res, await ShopService.update(this.scope(req), req.validated.body));
  }

  createInvite() {
    return async (req, res) => this.created(res, await ShopService.createInvite(this.scope(req)));
  }

  cancelInvite() {
    return async (req, res) => {
      await ShopService.cancelInvite(this.scope(req));
      this.noContent(res);
    };
  }

  /** Public: the shop's name and city for an invite link (before signing up). */
  preview() {
    return async (req, res) => this.ok(res, await ShopService.preview(req.validated.body.token, this.meta(req)));
  }

  /** Signed in, without a shop: accept an invite. */
  join() {
    return async (req, res) => this.ok(res, { shop: await ShopService.join(this.userId(req), req.validated.body.token, this.meta(req)) });
  }
}

export default new ShopController();
