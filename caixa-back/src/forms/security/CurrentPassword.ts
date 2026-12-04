import { z } from "zod";
import { BaseForm } from "../BaseForm.ts";
import { currentPasswordSchema } from "../shared/schemas.ts";

/** `{ currentPassword }`: start setting up two-step verification. */
export default class CurrentPassword extends BaseForm {
  static override get schemas() {
    return { body: z.object({ currentPassword: currentPasswordSchema }) };
  }
}
