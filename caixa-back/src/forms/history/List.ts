import { z } from "zod";
import { BaseForm } from "../BaseForm.ts";

/** `?scope=me` (my own actions, default) or `?scope=shop` (the shop's: services, shared bills). */
export default class HistoryList extends BaseForm {
  static override get schemas() {
    return { query: z.object({ scope: z.enum(["me", "shop"], { error: "Escopo inválido." }).default("me") }) };
  }
}
