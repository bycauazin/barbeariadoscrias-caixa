import { z } from "zod";
import { BaseForm } from "../BaseForm.ts";
import { currentPasswordSchema, secondFactorCodeSchema } from "../shared/schemas.ts";

/** `{ currentPassword, code? }`: the code is required only when 2FA is on (checked by the service). */
export default class DeleteAccount extends BaseForm {
  static override get schemas() {
    return { body: z.object({ currentPassword: currentPasswordSchema, code: secondFactorCodeSchema.optional() }) };
  }
}
