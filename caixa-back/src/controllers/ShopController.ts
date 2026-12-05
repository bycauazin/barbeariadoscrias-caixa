import type { Request } from "express";
import forms from "../forms/index.ts";
import OnboardingService from "../services/OnboardingService.ts";
import ShopService from "../services/ShopService.ts";
import { BaseController, type Handler } from "./BaseController.ts";

/** "Barbearia e sócios": the shop, its partners, the invite link, and joining with an invite. */
class ShopController extends BaseController {
  get routes() {
    return {
      shop: "/shop",
      invite: "/shop/invite",
      join: "/shop/join",
      leave: "/shop/leave",
      onboarding: "/onboarding",
      invitePreview: "/invites/preview",
    };
  }

  meta(req: Request) {
    return { ipAddress: req.ip ?? null };
  }

  /** "Primeiros passos" of the signed-in partner. */
  onboarding(): Handler {
    return async (req, res) => {
      this.ok(res, await OnboardingService.status(this.scope(req), this.auth(req).user.onboardingCompletedAt ?? null));
    };
  }

  get(): Handler {
    return async (req, res) => {
      this.ok(res, await ShopService.get(this.scope(req)));
    };
  }

  update(): Handler {
    return async (req, res) => {
      this.ok(res, await ShopService.update(this.scope(req), this.input(req, forms.shop.Update).body));
    };
  }

  createInvite(): Handler {
    return async (req, res) => {
      this.created(res, await ShopService.createInvite(this.scope(req)));
    };
  }

  cancelInvite(): Handler {
    return async (req, res) => {
      await ShopService.cancelInvite(this.scope(req));
      this.noContent(res);
    };
  }

  /** Public: the shop's name and city for an invite link (before signing up). */
  preview(): Handler {
    return async (req, res) => {
      this.ok(res, await ShopService.preview(this.input(req, forms.shop.InviteToken).body.token, this.meta(req)));
    };
  }

  /** Signed in, without a shop: accept an invite. */
  join(): Handler {
    return async (req, res) => {
      this.ok(res, { shop: await ShopService.join(this.userId(req), this.input(req, forms.shop.InviteToken).body.token, this.meta(req)) });
    };
  }

  leave(): Handler {
    return async (req, res) => {
      await ShopService.leave(this.scope(req));
      this.noContent(res);
    };
  }
}

export default new ShopController();
