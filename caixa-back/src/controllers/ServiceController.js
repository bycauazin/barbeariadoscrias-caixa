import ServiceService from "../services/ServiceService.js";
import { SUGGESTED_SERVICES } from "../shared/servicePresets.js";
import { BaseController } from "./BaseController.js";

/** "Serviços": the shop's list (every partner). Changes go to the shop's history. */
class ServiceController extends BaseController {
  get routes() {
    return { base: "/services", byId: "/services/:id", order: "/services/order", suggested: "/services/suggested" };
  }

  list() {
    return async (req, res) => this.ok(res, await ServiceService.list(this.scope(req)));
  }

  create() {
    return async (req, res) => this.created(res, await ServiceService.create(this.scope(req), req.validated.body));
  }

  update() {
    return async (req, res) => this.ok(res, await ServiceService.update(this.scope(req), req.validated.params.id, req.validated.body));
  }

  reorder() {
    return async (req, res) => this.ok(res, await ServiceService.reorder(this.scope(req), req.validated.body.ids));
  }

  remove() {
    return async (req, res) => this.ok(res, await ServiceService.remove(this.scope(req), req.validated.params.id));
  }

  /** First access: fill an empty list with the suggested services. */
  loadSuggested() {
    return async (req, res) => this.created(res, await ServiceService.loadPreset(this.scope(req), SUGGESTED_SERVICES));
  }
}

export default new ServiceController();
