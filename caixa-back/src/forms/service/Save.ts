import { z } from "zod";
import { SERVICE_ICONS } from "../../shared/servicePresets.ts";
import { SERVICE_NAME_MAX } from "../../shared/constants.ts";
import { BaseForm, type Validated } from "../BaseForm.ts";
import { idParams, positiveCentsSchema } from "../shared/schemas.ts";

const serviceName = z
  .string({ error: "Informe o nome do serviço." })
  .trim()
  .min(1, { error: "Informe o nome do serviço." })
  .max(SERVICE_NAME_MAX, { error: `Use no máximo ${SERVICE_NAME_MAX} caracteres.` });
const icon = z.enum(SERVICE_ICONS, { error: "Ícone inválido." });

/** New service: name, price (cents) and an icon. */
export class ServiceCreate extends BaseForm {
  static override get schemas() {
    return { body: z.strictObject({ name: serviceName, priceCents: positiveCentsSchema, icon: icon.default("scissors") }) };
  }
}

/** Edit: any of name, price, icon, active. */
export class ServiceUpdate extends BaseForm {
  static override get schemas() {
    return {
      params: idParams,
      body: z
        .strictObject({ name: serviceName.optional(), priceCents: positiveCentsSchema.optional(), icon: icon.optional(), active: z.boolean().optional() })
        .refine((d) => Object.keys(d).length > 0, { error: "Nada para atualizar." }),
    };
  }
}

export type ServiceCreateInput = Validated<typeof ServiceCreate>["body"];
export type ServiceUpdateInput = Validated<typeof ServiceUpdate>["body"];

/** New order of the whole list. */
export class ServiceReorder extends BaseForm {
  static override get schemas() {
    return { body: z.strictObject({ ids: z.array(z.uuid(), { error: "Lista inválida." }).min(1).max(100) }) };
  }
}
