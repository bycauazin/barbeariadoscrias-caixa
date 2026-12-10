import { z } from "zod";
import { CLIENT_NAME_MAX } from "../../shared/constants.ts";
import { BaseForm, type FormInput } from "../BaseForm.ts";
import { idParams } from "../shared/schemas.ts";

const body = z.strictObject({
  name: z
    .string({ error: "Informe o nome." })
    .trim()
    .min(1, { error: "Informe o nome." })
    .max(CLIENT_NAME_MAX, { error: `Use no máximo ${CLIENT_NAME_MAX} caracteres.` }),
});

export class ClientCreate extends BaseForm {
  static override get schemas() {
    return { body };
  }
}

/** "Renomear cliente": the barber's own client (individual). */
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
