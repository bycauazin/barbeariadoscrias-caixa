import { z } from "zod";
import { PASSWORD_MAX_LENGTH } from "../../shared/constants.ts";
import { BaseForm } from "../BaseForm.ts";
import { emailSchema } from "../shared/schemas.ts";

export default class ChangeEmail extends BaseForm {
  static override get schemas() {
    return {
      body: z.object({
        newEmail: emailSchema,
        currentPassword: z.string({ error: "Informe a senha atual." }).min(1, { error: "Informe a senha atual." }).max(PASSWORD_MAX_LENGTH),
      }),
    };
  }
}
