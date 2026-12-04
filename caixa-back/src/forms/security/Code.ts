import { z } from "zod";
import { BaseForm } from "../BaseForm.ts";
import { secondFactorCodeSchema } from "../shared/schemas.ts";

/** `{ code }`: the first code from the authenticator app, to turn 2FA on. */
export default class Code extends BaseForm {
  static override get schemas() {
    return { body: z.object({ code: secondFactorCodeSchema }) };
  }
}
