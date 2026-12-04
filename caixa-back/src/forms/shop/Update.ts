import { z } from "zod";
import { BaseForm } from "../BaseForm.ts";
import { shopTextSchema } from "../shared/schemas.ts";

/** "Barbearia e sócios": rename the shop or change its city (any partner; goes to the shop's history). */
export default class ShopUpdate extends BaseForm {
  static override get schemas() {
    return {
      body: z
        .object({ name: shopTextSchema("o nome da barbearia").optional(), city: shopTextSchema("a cidade").optional() })
        .refine((d) => Object.keys(d).length > 0, { error: "Nada para atualizar." }),
    };
  }
}
