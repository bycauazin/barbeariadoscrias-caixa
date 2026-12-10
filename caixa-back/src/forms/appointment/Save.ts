import { z } from "zod";
import { APPOINTMENT_MAX_ITEMS, APPOINTMENT_NOTE_MAX, CLIENT_NAME_MAX, PAYMENT_METHODS } from "../../shared/constants.ts";
import { isClockTime } from "../../utils/appointmentUtils.ts";
import { BaseForm, type FormInput } from "../BaseForm.ts";
import { civilDateSchema, idParams, nonNegativeCentsSchema, optionalTextSchema, positiveCentsSchema } from "../shared/schemas.ts";

const method = z.enum(PAYMENT_METHODS, { error: "Escolha a forma de pagamento." });

/**
 * An appointment. The barber (user) and the shop never come from here: they
 * come from the session (req.scope). Date and time are optional (now, in the
 * shop's time zone); each item's price is optional (the list price).
 *
 * Payment: `paymentMethod`, and optionally `split` (a second part in another
 * method; the rest went by `paymentMethod`). `courtesy: true` = a free cut:
 * no payment method, every price becomes 0. `allowDuplicate: true` saves even
 * when the same appointment was launched a moment ago.
 *
 * Fiado ("Livro da Pimenta"): `owedCents` is the part the client did not pay
 * (0 or missing = paid in full; the total = paid nothing, and then there is
 * no payment method). A fiado needs the client's name. The service checks it
 * against the total, which only it knows.
 */
const body = z
  .strictObject({
    items: z
      .array(z.strictObject({ serviceId: z.uuid({ error: "Serviço inválido." }), priceCents: positiveCentsSchema.optional() }), { error: "Escolha pelo menos um serviço." })
      .min(1, { error: "Escolha pelo menos um serviço." })
      .max(APPOINTMENT_MAX_ITEMS, { error: `No máximo ${APPOINTMENT_MAX_ITEMS} serviços por atendimento.` }),
    paymentMethod: method.nullable().optional(),
    split: z.strictObject({ method, amountCents: positiveCentsSchema }).nullable().optional(),
    courtesy: z.boolean().optional(),
    owedCents: nonNegativeCentsSchema.optional(),
    allowDuplicate: z.boolean().optional(),
    clientId: z.uuid({ error: "Escolha o cliente." }).nullable().optional(),
    clientName: optionalTextSchema(CLIENT_NAME_MAX),
    note: optionalTextSchema(APPOINTMENT_NOTE_MAX),
    date: civilDateSchema.optional(),
    time: z.string().refine(isClockTime, { error: "Hora inválida." }).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.courtesy) {
      if (value.paymentMethod) ctx.addIssue({ code: "custom", path: ["paymentMethod"], message: "Cortesia não tem forma de pagamento." });
      if (value.split) ctx.addIssue({ code: "custom", path: ["split"], message: "Cortesia não tem forma de pagamento." });
      if (value.owedCents) ctx.addIssue({ code: "custom", path: ["owedCents"], message: "Cortesia não fica devendo." });
    } else if (!value.paymentMethod && !value.owedCents) {
      ctx.addIssue({ code: "custom", path: ["paymentMethod"], message: "Escolha a forma de pagamento." });
    }
  });

/** An appointment as the API receives it (after validation). */
export type AppointmentInput = z.output<typeof body>;

export class AppointmentCreate extends BaseForm {
  static override get schemas() {
    return { body };
  }
}

export class AppointmentUpdate extends BaseForm {
  static override get schemas() {
    return { params: idParams, body };
  }
}

/** What the screen sends to create or edit an appointment. */
export type AppointmentRequest = FormInput<typeof AppointmentCreate>;

/** `?date=YYYY-MM-DD` (default: today in the shop's time zone). */
export class AppointmentDay extends BaseForm {
  static override get schemas() {
    return { query: z.object({ date: civilDateSchema.optional() }) };
  }
}
