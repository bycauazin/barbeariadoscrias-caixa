import { z } from "zod";
import { BaseForm } from "../BaseForm.ts";
import { inviteTokenSchema } from "../shared/schemas.ts";

/** `{ token }` of a "convidar sócio" link (preview before signing up, or joining while signed in). */
export default class InviteToken extends BaseForm {
  static override get schemas() {
    return { body: z.object({ token: inviteTokenSchema }) };
  }
}
