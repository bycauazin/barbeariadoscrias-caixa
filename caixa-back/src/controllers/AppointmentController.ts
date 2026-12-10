import forms from "../forms/index.ts";
import AppointmentService from "../services/AppointmentService.ts";
import ClientService from "../services/ClientService.ts";
import ReportService from "../services/ReportService.ts";
import { BaseController, type Handler } from "./BaseController.ts";

/** Atendimentos and clientes: the barber's own (individual) data. */
class AppointmentController extends BaseController {
  get routes() {
    return { base: "/appointments", byId: "/appointments/:id", topServices: "/appointments/top-services", clients: "/clients", client: "/clients/:id", mergeClient: "/clients/:id/merge", reports: "/reports" };
  }

  day(): Handler {
    return async (req, res) => {
      this.ok(res, await AppointmentService.listDay(this.scope(req), this.input(req, forms.appointment.Day).query.date));
    };
  }

  get(): Handler {
    return async (req, res) => {
      this.ok(res, await AppointmentService.get(this.scope(req), this.input(req, forms.shared.ById).params.id));
    };
  }

  create(): Handler {
    return async (req, res) => {
      this.created(res, await AppointmentService.create(this.scope(req), this.input(req, forms.appointment.Create).body));
    };
  }

  update(): Handler {
    return async (req, res) => {
      const { params, body } = this.input(req, forms.appointment.Update);
      this.ok(res, await AppointmentService.update(this.scope(req), params.id, body));
    };
  }

  remove(): Handler {
    return async (req, res) => {
      await AppointmentService.remove(this.scope(req), this.input(req, forms.shared.ById).params.id);
      this.noContent(res);
    };
  }

  topServices(): Handler {
    return async (req, res) => {
      this.ok(res, await AppointmentService.topServices(this.scope(req)));
    };
  }

  report(): Handler {
    return async (req, res) => {
      this.ok(res, await ReportService.report(this.scope(req), this.input(req, forms.report.Query).query));
    };
  }

  createClient(): Handler {
    return async (req, res) => {
      this.created(res, await ClientService.create(this.scope(req), this.input(req, forms.client.Create).body.name));
    };
  }

  renameClient(): Handler {
    return async (req, res) => {
      const { params, body } = this.input(req, forms.client.Rename);
      this.ok(res, await ClientService.rename(this.scope(req), params.id, body.name));
    };
  }

  mergeClient(): Handler {
    return async (req, res) => {
      const { params, body } = this.input(req, forms.client.Merge);
      this.ok(res, await ClientService.merge(this.scope(req), params.id, body.intoId));
    };
  }

  clients(): Handler {
    return async (req, res) => {
      this.ok(res, await ClientService.list(this.scope(req)));
    };
  }
}

export default new AppointmentController();
