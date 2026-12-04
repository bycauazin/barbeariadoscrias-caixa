import { z } from "zod";
import { BaseForm } from "../BaseForm.ts";
import { emailSchema } from "../shared/schemas.ts";

/** `{ email }`: forgot password, resend the confirmation link. */
export default class EmailOnly extends BaseForm {
  static override get schemas() {
    return { body: z.object({ email: emailSchema }) };
  }
}
