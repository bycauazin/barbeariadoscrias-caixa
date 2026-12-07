import forms from "../forms/index.ts";
import ServiceService from "../services/ServiceService.ts";
import { BaseController, type Handler } from "./BaseController.ts";

/** "Serviços": the shop's list (every partner). Changes go to the shop's history. */
class ServiceController extends BaseController {
  get routes() {
    return { base: "/services", byId: "/services/:id", order: "/services/order" };
  }

  list(): Handler {
    return async (req, res) => {
      this.ok(res, await ServiceService.list(this.scope(req)));
    };
  }

  create(): Handler {
    return async (req, res) => {
      this.created(res, await ServiceService.create(this.scope(req), this.input(req, forms.service.Create).body));
    };
  }

  update(): Handler {
    return async (req, res) => {
      const { params, body } = this.input(req, forms.service.Update);
      this.ok(res, await ServiceService.update(this.scope(req), params.id, body));
    };
  }

  reorder(): Handler {
    return async (req, res) => {
      this.ok(res, await ServiceService.reorder(this.scope(req), this.input(req, forms.service.Reorder).body.ids));
    };
  }

  remove(): Handler {
    return async (req, res) => {
      this.ok(res, await ServiceService.remove(this.scope(req), this.input(req, forms.shared.ById).params.id));
    };
  }
}

export default new ServiceController();
