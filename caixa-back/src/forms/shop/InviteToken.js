import { z } from "zod";
import { BaseForm } from "../BaseForm.js";
import { inviteTokenSchema } from "../shared/schemas.js";

/** `{ token }` of a "convidar sócio" link (preview before signing up, or joining while signed in). */
export default class InviteToken extends BaseForm {
  static get schemas() {
    return { body: z.object({ token: inviteTokenSchema }) };
  }
}
