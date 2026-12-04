import { z } from "zod";
import { BaseForm } from "../BaseForm.js";

/** `?scope=me` (my own actions, default) or `?scope=shop` (the shop's: services, shared bills). */
export default class HistoryList extends BaseForm {
  static get schemas() {
    return { query: z.object({ scope: z.enum(["me", "shop"], { error: "Escopo inválido." }).default("me") }) };
  }
}
