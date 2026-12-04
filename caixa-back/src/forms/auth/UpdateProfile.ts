import { z } from "zod";
import { BaseForm } from "../BaseForm.ts";

/** Name and/or the "first steps" guide state. */
export default class UpdateProfile extends BaseForm {
  static override get schemas() {
    return {
      body: z
        .object({
          name: z.string().trim().min(1, { error: "Informe seu nome." }).max(80, { error: "Use no máximo 80 caracteres." }).optional(),
          onboardingCompleted: z.boolean().optional(),
        })
        .refine((d) => Object.keys(d).length > 0, { error: "Nada para atualizar." }),
    };
  }
}
