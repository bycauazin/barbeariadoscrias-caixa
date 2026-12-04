import { SESSION_COOKIE, sessionCookieOptions } from "../config/session.ts";
import forms from "../forms/index.ts";
import AccountSecurityService from "../services/AccountSecurityService.ts";
import { BaseController, type Handler } from "./BaseController.ts";

/** "Configurações → Segurança": devices, two-step verification, your data. */
class SecurityController extends BaseController {
  get routes() {
    return {
      sessions: "/me/sessions",
      session: "/me/sessions/:id",
      twoFactor: "/me/two-factor",
      twoFactorSetup: "/me/two-factor/setup",
      twoFactorEnable: "/me/two-factor/enable",
      twoFactorDisable: "/me/two-factor/disable",
      recoveryCodes: "/me/two-factor/recovery-codes",
      exportData: "/me/export",
      account: "/me",
    };
  }

  listSessions(): Handler {
    return async (req, res) => {
      this.ok(res, await AccountSecurityService.listSessions(this.userId(req), this.auth(req).sessionId));
    };
  }

  revokeSession(): Handler {
    return async (req, res) => {
      await AccountSecurityService.revokeSession(this.userId(req), this.input(req, forms.security.SessionById).params.id);
      this.noContent(res);
    };
  }

  revokeOtherSessions(): Handler {
    return async (req, res) => {
      this.ok(res, await AccountSecurityService.revokeOtherSessions(this.userId(req), this.auth(req).sessionId));
    };
  }

  twoFactorStatus(): Handler {
    return async (req, res) => {
      this.ok(res, await AccountSecurityService.twoFactorStatus(this.userId(req)));
    };
  }

  startTwoFactor(): Handler {
    return async (req, res) => {
      this.ok(res, await AccountSecurityService.startTwoFactor(this.userId(req), this.input(req, forms.security.CurrentPassword).body.currentPassword));
    };
  }

  enableTwoFactor(): Handler {
    return async (req, res) => {
      this.ok(res, await AccountSecurityService.enableTwoFactor(this.userId(req), this.auth(req).sessionId, this.input(req, forms.security.Code).body.code));
    };
  }

  disableTwoFactor(): Handler {
    return async (req, res) => {
      await AccountSecurityService.disableTwoFactor(this.userId(req), this.input(req, forms.security.PasswordAndCode).body);
      this.noContent(res);
    };
  }

  regenerateRecoveryCodes(): Handler {
    return async (req, res) => {
      this.ok(res, await AccountSecurityService.regenerateRecoveryCodes(this.userId(req), this.input(req, forms.security.PasswordAndCode).body));
    };
  }

  exportData(): Handler {
    return async (req, res) => {
      this.ok(res, await AccountSecurityService.exportData(this.userId(req)));
    };
  }

  deleteAccount(): Handler {
    return async (req, res) => {
      await AccountSecurityService.deleteAccount(this.userId(req), this.input(req, forms.security.DeleteAccount).body);
      res.clearCookie(SESSION_COOKIE, sessionCookieOptions);
      this.noContent(res);
    };
  }
}

export default new SecurityController();
