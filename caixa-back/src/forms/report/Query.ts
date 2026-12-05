import { z } from "zod";
import { BaseForm } from "../BaseForm.ts";
import { civilDateSchema } from "../shared/schemas.ts";

/** `?preset=today|7d|month` or `?from=YYYY-MM-DD&to=YYYY-MM-DD` (default: this month so far). */
export default class ReportQuery extends BaseForm {
  static override get schemas() {
    return {
      query: z.object({
        preset: z.enum(["today", "7d", "month"], { error: "Período inválido." }).optional(),
        from: civilDateSchema.optional(),
        to: civilDateSchema.optional(),
      }),
    };
  }
}
