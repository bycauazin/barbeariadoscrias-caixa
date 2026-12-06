import type { Request, Response } from "express";
import { SESSION_COOKIE, sessionCookieOptions } from "../config/session.ts";
import forms from "../forms/index.ts";
import AuthService, { type SignedIn } from "../services/AuthService.ts";
import SignupInviteService from "../services/SignupInviteService.ts";
import { BaseController, type Handler } from "./BaseController.ts";

class AuthController extends BaseController {
  get routes() {
    return {
      options: "/auth/options",
      login: "/auth/login",
      loginTwoFactor: "/auth/login/two-factor",
      logout: "/auth/logout",
      demo: "/auth/demo",
      me: "/auth/me",
      register: "/auth/register",
      signupInvitePreview: "/auth/signup-invite/preview",
      verifyEmail: "/auth/verify-email",
      resendVerification: "/auth/resend-verification",
      forgotPassword: "/auth/forgot-password",
      resetPassword: "/auth/reset-password",
      confirmEmailChange: "/auth/confirm-email-change",
      profile: "/me",
      password: "/me/password",
      email: "/me/email",
    };
  }

  /** Client IP (real one behind a proxy when TRUST_PROXY=true). */
  meta(req: Request) {
    return { ipAddress: req.ip ?? null, userAgent: req.get("user-agent") ?? null };
  }

  options(): Handler {
    return (_req, res) => {
      this.ok(res, AuthService.options());
    };
  }

  /** Public: whether a "link de cadastro" still works (before showing the form). */
  signupInvitePreview(): Handler {
    return async (req, res) => {
      this.ok(res, await SignupInviteService.preview(this.input(req, forms.shop.InviteToken).body.token, this.meta(req)));
    };
  }

  register(): Handler {
    return async (req, res) => {
      this.ok(res, await AuthService.register(this.input(req, forms.auth.Register).body, this.meta(req)), {}, 202);
    };
  }

  verifyEmail(): Handler {
    return async (req, res) => {
      this.ok(res, await AuthService.verifyEmail(this.input(req, forms.auth.TokenOnly).body.token));
    };
  }

  resendVerification(): Handler {
    return async (req, res) => {
      await AuthService.resendVerification(this.input(req, forms.auth.EmailOnly).body.email, this.meta(req));
      this.noContent(res);
    };
  }

  forgotPassword(): Handler {
    return async (req, res) => {
      await AuthService.forgotPassword(this.input(req, forms.auth.EmailOnly).body.email, this.meta(req));
      this.noContent(res);
    };
  }

  resetPassword(): Handler {
    return async (req, res) => {
      await AuthService.resetPassword(this.input(req, forms.auth.ResetPassword).body);
      this.noContent(res);
    };
  }

  confirmEmailChange(): Handler {
    return async (req, res) => {
      await AuthService.confirmEmailChange(this.input(req, forms.auth.TokenOnly).body.token);
      this.noContent(res);
    };
  }

  changeEmail(): Handler {
    return async (req, res) => {
      this.ok(res, await AuthService.requestEmailChange({ userId: this.userId(req), ...this.input(req, forms.auth.ChangeEmail).body }));
    };
  }

  login(): Handler {
    return async (req, res) => {
      const result = await AuthService.login(this.input(req, forms.auth.Login).body, this.meta(req));
      // Two-step verification on: no cookie yet, the client asks for the code.
      if ("twoFactorRequired" in result) return this.ok(res, { twoFactorRequired: true, ticket: result.ticket });
      this.signIn(res, result);
    };
  }

  loginTwoFactor(): Handler {
    return async (req, res) => {
      this.signIn(res, await AuthService.loginTwoFactor(this.input(req, forms.auth.LoginTwoFactor).body, this.meta(req)));
    };
  }

  signIn(res: Response, { token, expiresAt, user }: SignedIn): void {
    res.cookie(SESSION_COOKIE, token, { ...sessionCookieOptions, expires: expiresAt });
    this.ok(res, { user });
  }

  logout(): Handler {
    return async (req, res) => {
      if (req.auth) await AuthService.logout(req.auth.sessionId, req.auth.user);
      res.clearCookie(SESSION_COOKIE, sessionCookieOptions);
      this.noContent(res);
    };
  }

  /** "Ver demonstração": a demo account just for this visitor, signed in on this device. */
  openDemo(): Handler {
    return async (req, res) => {
      this.signIn(res, await AuthService.openDemo(req.auth, this.meta(req)));
    };
  }

  me(): Handler {
    return async (req, res) => {
      this.ok(res, { user: await AuthService.publicUser(this.auth(req).user) });
    };
  }

  updateProfile(): Handler {
    return async (req, res) => {
      this.ok(res, { user: await AuthService.updateProfile(this.userId(req), this.input(req, forms.auth.UpdateProfile).body) });
    };
  }

  changePassword(): Handler {
    return async (req, res) => {
      const result = await AuthService.changePassword({ userId: this.userId(req), sessionId: this.auth(req).sessionId, ...this.input(req, forms.auth.ChangePassword).body });
      this.ok(res, result);
    };
  }
}

export default new AuthController();
