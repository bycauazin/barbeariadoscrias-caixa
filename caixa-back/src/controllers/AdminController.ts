import forms from "../forms/index.ts";
import AdminService from "../services/AdminService.ts";
import SignupInviteService from "../services/SignupInviteService.ts";
import { BaseController, type Handler } from "./BaseController.ts";

/** "Configurações → Admin da plataforma" (platform admins only). */
class AdminController extends BaseController {
  get routes() {
    return {
      users: "/admin/users",
      shops: "/admin/shops",
      user: "/admin/users/:id",
      approve: "/admin/users/:id/approve",
      signupInvites: "/admin/signup-invites",
      signupInvite: "/admin/signup-invites/:id",
    };
  }

  listUsers(): Handler {
    return async (_req, res) => {
      this.ok(res, await AdminService.listUsers());
    };
  }

  listShops(): Handler {
    return async (_req, res) => {
      this.ok(res, await AdminService.listShops());
    };
  }

  listSignupInvites(): Handler {
    return async (_req, res) => {
      this.ok(res, await SignupInviteService.list());
    };
  }

  createSignupInvite(): Handler {
    return async (req, res) => {
      this.created(res, await SignupInviteService.create(this.userId(req), this.input(req, forms.admin.SignupInviteCreate).body.label ?? null));
    };
  }

  cancelSignupInvite(): Handler {
    return async (req, res) => {
      await SignupInviteService.cancel(this.userId(req), this.input(req, forms.admin.SignupInviteById).params.id);
      this.noContent(res);
    };
  }

  approve(): Handler {
    return async (req, res) => {
      await AdminService.approve(this.userId(req), this.input(req, forms.shared.ById).params.id);
      this.noContent(res);
    };
  }

  remove(): Handler {
    return async (req, res) => {
      await AdminService.remove(this.userId(req), this.input(req, forms.shared.ById).params.id);
      this.noContent(res);
    };
  }
}

export default new AdminController();
