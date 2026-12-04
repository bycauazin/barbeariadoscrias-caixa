import { z } from "zod";
import { APPOINTMENT_MAX_ITEMS, APPOINTMENT_NOTE_MAX, CLIENT_NAME_MAX, PAYMENT_METHODS } from "../../shared/constants.ts";
import { isClockTime } from "../../utils/appointmentUtils.ts";
import { BaseForm, type FormInput } from "../BaseForm.ts";
import { civilDateSchema, idParams, optionalTextSchema, positiveCentsSchema } from "../shared/schemas.ts";

/**
 * An appointment. The barber (user) and the shop never come from here: they
 * come from the session (req.scope). Date and time are optional (now, in the
 * shop's time zone); each item's price is optional (the list price).
 */
const body = z.strictObject({
  items: z
    .array(z.strictObject({ serviceId: z.uuid({ error: "Serviço inválido." }), priceCents: positiveCentsSchema.optional() }), { error: "Escolha pelo menos um serviço." })
    .min(1, { error: "Escolha pelo menos um serviço." })
    .max(APPOINTMENT_MAX_ITEMS, { error: `No máximo ${APPOINTMENT_MAX_ITEMS} serviços por atendimento.` }),
  paymentMethod: z.enum(PAYMENT_METHODS, { error: "Escolha a forma de pagamento." }),
  clientName: optionalTextSchema(CLIENT_NAME_MAX),
  note: optionalTextSchema(APPOINTMENT_NOTE_MAX),
  date: civilDateSchema.optional(),
  time: z.string().refine(isClockTime, { error: "Hora inválida." }).optional(),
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
