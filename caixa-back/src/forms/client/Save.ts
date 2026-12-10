import { z } from "zod";
import { CLIENT_NAME_MAX, CLIENT_NOTE_MAX } from "../../shared/constants.ts";
import { normalizePhone } from "../../utils/phoneUtils.ts";
import { BaseForm, type FormInput } from "../BaseForm.ts";
import { idParams } from "../shared/schemas.ts";

const PHONE_ERROR = "Use o número com DDD, por exemplo (21) 99999-8888.";

/** WhatsApp: empty clears it; anything else must be a number WhatsApp can open. */
const phoneSchema = z
  .string()
  .trim()
  .max(30, { error: PHONE_ERROR })
  .transform((value, ctx) => {
    if (value === "") return null;
    const phone = normalizePhone(value);
    if (!phone) ctx.addIssue({ code: "custom", message: PHONE_ERROR });
    return phone;
  })
  .nullable()
  .optional();

export const NOTE_REQUIRED = "Diga como lembrar dele (ex.: da rua 10, irmão do Ian, o gordo).";

/** Name, "Como lembrar" (note, required: it is how the barber tells his Luans apart) and WhatsApp (phone; left out stays as it is). */
const body = z.strictObject({
  name: z
    .string({ error: "Informe o nome." })
    .trim()
    .min(1, { error: "Informe o nome." })
    .max(CLIENT_NAME_MAX, { error: `Use no máximo ${CLIENT_NAME_MAX} caracteres.` }),
  note: z
    .string({ error: NOTE_REQUIRED })
    .trim()
    .min(1, { error: NOTE_REQUIRED })
    .max(CLIENT_NOTE_MAX, { error: `Use no máximo ${CLIENT_NOTE_MAX} caracteres.` }),
  phone: phoneSchema,
});

export class ClientCreate extends BaseForm {
  static override get schemas() {
    return { body };
  }
}

/** "Editar cliente": the barber's own client (individual). */
export class ClientRename extends BaseForm {
  static override get schemas() {
    return { params: idParams, body };
  }
}

/** "Juntar clientes": the visits of `:id` go to `intoId`, and `:id` goes away. */
export class ClientMerge extends BaseForm {
  static override get schemas() {
    return { params: idParams, body: z.strictObject({ intoId: z.uuid({ error: "Escolha o cliente." }) }) };
  }
}

export type ClientRenameRequest = FormInput<typeof ClientRename>;
export type ClientMergeRequest = FormInput<typeof ClientMerge>;
