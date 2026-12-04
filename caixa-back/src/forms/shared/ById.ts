import { BaseForm } from "../BaseForm.ts";
import { idParams } from "./schemas.ts";

/** Routes that only take an :id (get, delete, actions without body). */
export default class ById extends BaseForm {
  static override get schemas() {
    return { params: idParams };
  }
}
