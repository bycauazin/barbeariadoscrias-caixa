import { z } from "zod";
import { BaseForm } from "../BaseForm.ts";
import { optionalTextSchema } from "../shared/schemas.ts";

/** "Gerar link de cadastro": an optional note of who it is for (the admin sees it in the list). */
export class SignupInviteCreate extends BaseForm {
  static override get schemas() {
    return { body: z.strictObject({ label: optionalTextSchema(60) }) };
  }
}

/** A link de cadastro by its id (the token's HMAC, 64 hex characters). */
export class SignupInviteById extends BaseForm {
  static override get schemas() {
    return { params: z.object({ id: z.string().regex(/^[0-9a-f]{64}$/) }) };
  }
}
