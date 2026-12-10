import { z } from "zod";
import { CLIENT_NAME_MAX, PAYMENT_METHODS, TAB_NOTE_MAX } from "../../shared/constants.ts";
import { isClockTime } from "../../utils/appointmentUtils.ts";
import { BaseForm, type FormInput } from "../BaseForm.ts";
import { civilDateSchema, idParams, optionalTextSchema, positiveCentsSchema } from "../shared/schemas.ts";

/**
 * Livro da Pimenta (individual). The barber and the shop never come from
 * here: they come from the session (req.scope). A client is named (and
 * created when new) or picked by id; date defaults to today.
 */
const clientName = z
  .string({ error: "Informe o nome do cliente." })
  .trim()
  .min(1, { error: "Informe o nome do cliente." })
  .max(CLIENT_NAME_MAX, { error: `Use no máximo ${CLIENT_NAME_MAX} caracteres.` });

const entryBody = z.strictObject({
  clientId: z.uuid({ error: "Escolha o cliente." }).optional(),
  clientName: clientName.optional(),
  amountCents: positiveCentsSchema,
  date: civilDateSchema.optional(),
  note: optionalTextSchema(TAB_NOTE_MAX),
}).refine((entry) => entry.clientId !== undefined || entry.clientName !== undefined, {
  path: ["clientId"],
  error: "Escolha o cliente.",
});

/** "Anotar fiado": a debt written straight in the book (not from an appointment). */
export class TabEntryCreate extends BaseForm {
  static override get schemas() {
    return { body: entryBody };
  }
}

/** Fix an entry: value, day or note (the client stays). */
export class TabEntryUpdate extends BaseForm {
  static override get schemas() {
    return { params: idParams, body: z.strictObject({ amountCents: positiveCentsSchema.optional(), date: civilDateSchema.optional(), note: optionalTextSchema(TAB_NOTE_MAX) }) };
  }
}

/** "Recebi": a client paid back (part of) what they owe. The money enters the closing of `date`. */
export class TabPaymentCreate extends BaseForm {
  static override get schemas() {
    return {
      body: z.strictObject({
        clientId: z.uuid({ error: "Escolha o cliente." }),
        amountCents: positiveCentsSchema,
        method: z.enum(PAYMENT_METHODS, { error: "Escolha a forma de pagamento." }),
        date: civilDateSchema.optional(),
        time: z.string().refine(isClockTime, { error: "Hora inválida." }).optional(),
        note: optionalTextSchema(TAB_NOTE_MAX),
      }),
    };
  }
}

/** `/pimenta/clients/:id`: one client's page in the book. */
export class TabClient extends BaseForm {
  static override get schemas() {
    return { params: idParams };
  }
}

export type TabEntryRequest = FormInput<typeof TabEntryCreate>;
export type TabEntryChange = FormInput<typeof TabEntryUpdate>;
export type TabPaymentRequest = FormInput<typeof TabPaymentCreate>;
export type TabEntryInput = z.output<typeof entryBody>;
