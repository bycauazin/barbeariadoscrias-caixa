import { z } from "zod";
import { BaseForm } from "../BaseForm.ts";
import { linkTokenSchema } from "../shared/schemas.ts";

/** `{ token }` from an e-mail link (confirm e-mail, confirm new e-mail). */
export default class TokenOnly extends BaseForm {
  static override get schemas() {
    return { body: z.object({ token: linkTokenSchema }) };
  }
}
