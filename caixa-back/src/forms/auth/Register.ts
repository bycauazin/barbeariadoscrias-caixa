import { z } from "zod";
import { BaseForm } from "../BaseForm.ts";
import { emailSchema, inviteTokenSchema, newPasswordSchema, shopTextSchema } from "../shared/schemas.ts";

/**
 * Public sign-up, in one of two ways:
 * - a new shop: `shopName` + `shopCity` (the platform admin approves it, and
 *   the shop is created then);
 * - joining a partner's shop: `inviteToken` from "convidar sócio" (no
 *   approval: a partner already vouched for this person);
 * - a new shop through a platform admin's "link de cadastro": `signupToken`
 *   plus `shopName` + `shopCity` (no approval).
 */
export default class Register extends BaseForm {
  static override get schemas() {
    return {
      body: z
        .object({
          name: z.string({ error: "Informe seu nome." }).trim().min(1, { error: "Informe seu nome." }).max(80, { error: "Use no máximo 80 caracteres." }),
          email: emailSchema,
          password: newPasswordSchema,
          inviteToken: inviteTokenSchema.optional(),
          signupToken: inviteTokenSchema.optional(),
          shopName: shopTextSchema("o nome da barbearia").optional(),
          shopCity: shopTextSchema("a cidade").optional(),
        })
        .superRefine((d, ctx) => {
          if (d.inviteToken && d.signupToken) ctx.addIssue({ code: "custom", path: ["inviteToken"], message: "Use um link só." });
          if (d.inviteToken) {
            if (d.shopName || d.shopCity) ctx.addIssue({ code: "custom", path: ["shopName"], message: "Com convite, a barbearia já existe." });
            return;
          }
          if (!d.shopName) ctx.addIssue({ code: "custom", path: ["shopName"], message: "Informe o nome da barbearia." });
          if (!d.shopCity) ctx.addIssue({ code: "custom", path: ["shopCity"], message: "Informe a cidade." });
        }),
    };
  }
}
