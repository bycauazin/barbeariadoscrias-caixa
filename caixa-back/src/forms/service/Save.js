import { z } from "zod";
import { SERVICE_ICONS } from "../../shared/servicePresets.js";
import { SERVICE_NAME_MAX } from "../../shared/constants.js";
import { BaseForm } from "../BaseForm.js";
import { idParams, positiveCentsSchema } from "../shared/schemas.js";

const serviceName = z
  .string({ error: "Informe o nome do serviço." })
  .trim()
  .min(1, { error: "Informe o nome do serviço." })
  .max(SERVICE_NAME_MAX, { error: `Use no máximo ${SERVICE_NAME_MAX} caracteres.` });
const icon = z.enum(SERVICE_ICONS, { error: "Ícone inválido." });

/** New service: name, price (cents) and an icon. */
export class ServiceCreate extends BaseForm {
  static get schemas() {
    return { body: z.strictObject({ name: serviceName, priceCents: positiveCentsSchema, icon: icon.default("scissors") }) };
  }
}

/** Edit: any of name, price, icon, active. */
export class ServiceUpdate extends BaseForm {
  static get schemas() {
    return {
      params: idParams,
      body: z
        .strictObject({ name: serviceName.optional(), priceCents: positiveCentsSchema.optional(), icon: icon.optional(), active: z.boolean().optional() })
        .refine((d) => Object.keys(d).length > 0, { error: "Nada para atualizar." }),
    };
  }
}

/** New order of the whole list. */
export class ServiceReorder extends BaseForm {
  static get schemas() {
    return { body: z.strictObject({ ids: z.array(z.uuid(), { error: "Lista inválida." }).min(1).max(100) }) };
  }
}
