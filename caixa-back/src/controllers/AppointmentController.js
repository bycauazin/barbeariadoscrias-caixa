import AppointmentService from "../services/AppointmentService.js";
import ClientService from "../services/ClientService.js";
import { BaseController } from "./BaseController.js";

/** Atendimentos and clientes: the barber's own (individual) data. */
class AppointmentController extends BaseController {
  get routes() {
    return { base: "/appointments", byId: "/appointments/:id", topServices: "/appointments/top-services", clients: "/clients" };
  }

  day() {
    return async (req, res) => this.ok(res, await AppointmentService.listDay(this.scope(req), req.validated.query.date));
  }

  get() {
    return async (req, res) => this.ok(res, await AppointmentService.get(this.scope(req), req.validated.params.id));
  }

  create() {
    return async (req, res) => this.created(res, await AppointmentService.create(this.scope(req), req.validated.body));
  }

  update() {
    return async (req, res) => this.ok(res, await AppointmentService.update(this.scope(req), req.validated.params.id, req.validated.body));
  }

  remove() {
    return async (req, res) => {
      await AppointmentService.remove(this.scope(req), req.validated.params.id);
      this.noContent(res);
    };
  }

  topServices() {
    return async (req, res) => this.ok(res, await AppointmentService.topServices(this.scope(req)));
  }

  clients() {
    return async (req, res) => this.ok(res, await ClientService.list(this.scope(req)));
  }
}

export default new AppointmentController();
