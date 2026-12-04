import { z } from "zod";
import { BaseForm } from "../BaseForm.ts";
import { currentPasswordSchema, secondFactorCodeSchema } from "../shared/schemas.ts";

/** `{ currentPassword, code }`: turn 2FA off, new recovery codes. */
export default class PasswordAndCode extends BaseForm {
  static override get schemas() {
    return { body: z.object({ currentPassword: currentPasswordSchema, code: secondFactorCodeSchema }) };
  }
}
