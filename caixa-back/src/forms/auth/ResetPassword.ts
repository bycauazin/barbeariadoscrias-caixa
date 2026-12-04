import { z } from "zod";
import { BaseForm } from "../BaseForm.ts";
import { linkTokenSchema, newPasswordSchema } from "../shared/schemas.ts";

export default class ResetPassword extends BaseForm {
  static override get schemas() {
    return { body: z.object({ token: linkTokenSchema, password: newPasswordSchema }) };
  }
}
