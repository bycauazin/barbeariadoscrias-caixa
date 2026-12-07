import forms from "../forms/index.ts";
import TabService from "../services/TabService.ts";
import { BaseController, type Handler } from "./BaseController.ts";

/** Livro da Pimenta: the barber's own fiado book (individual). */
class TabController extends BaseController {
  get routes() {
    return {
      base: "/pimenta",
      client: "/pimenta/clients/:id",
      entries: "/pimenta/entries",
      entry: "/pimenta/entries/:id",
      payments: "/pimenta/payments",
      payment: "/pimenta/payments/:id",
    };
  }

  overview(): Handler {
    return async (req, res) => {
      this.ok(res, await TabService.overview(this.scope(req)));
    };
  }

  client(): Handler {
    return async (req, res) => {
      this.ok(res, await TabService.client(this.scope(req), this.input(req, forms.tab.Client).params.id));
    };
  }

  addEntry(): Handler {
    return async (req, res) => {
      this.created(res, await TabService.addEntry(this.scope(req), this.input(req, forms.tab.EntryCreate).body));
    };
  }

  updateEntry(): Handler {
    return async (req, res) => {
      const { params, body } = this.input(req, forms.tab.EntryUpdate);
      this.ok(res, await TabService.updateEntry(this.scope(req), params.id, body));
    };
  }

  removeEntry(): Handler {
    return async (req, res) => {
      this.ok(res, await TabService.removeEntry(this.scope(req), this.input(req, forms.shared.ById).params.id));
    };
  }

  receive(): Handler {
    return async (req, res) => {
      this.created(res, await TabService.receive(this.scope(req), this.input(req, forms.tab.PaymentCreate).body));
    };
  }

  removePayment(): Handler {
    return async (req, res) => {
      this.ok(res, await TabService.removePayment(this.scope(req), this.input(req, forms.shared.ById).params.id));
    };
  }
}

export default new TabController();
