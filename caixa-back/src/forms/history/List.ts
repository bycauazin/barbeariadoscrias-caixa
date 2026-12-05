import { z } from "zod";
import { BaseForm } from "../BaseForm.ts";

/** `?scope=me` (my own actions, default), `?scope=shop` (the shop's: services, shared bills) or `?scope=bills` (the "mural": shared bills only). */
export default class HistoryList extends BaseForm {
  static override get schemas() {
    return { query: z.object({ scope: z.enum(["me", "shop", "bills"], { error: "Escopo inválido." }).default("me") }) };
  }
}
