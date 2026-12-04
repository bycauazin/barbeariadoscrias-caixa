import forms from "../forms/index.ts";
import HistoryService from "../services/HistoryService.ts";
import { BaseController, type Handler } from "./BaseController.ts";

/** "Histórico": my actions (`?scope=me`) or the shop's (`?scope=shop`), each one undoable by its author. */
class HistoryController extends BaseController {
  get routes() {
    return {
      base: "/history",
      undo: "/history/:id/undo",
      undoFrom: "/history/:id/undo-from",
    };
  }

  list(): Handler {
    return async (req, res) => {
      this.ok(res, await HistoryService.list(this.scope(req), this.input(req, forms.history.List).query.scope));
    };
  }

  undo(): Handler {
    return async (req, res) => {
      this.ok(res, await HistoryService.undo(this.scope(req), this.input(req, forms.shared.ById).params.id));
    };
  }

  undoFrom(): Handler {
    return async (req, res) => {
      this.ok(res, await HistoryService.undoFrom(this.scope(req), this.input(req, forms.shared.ById).params.id));
    };
  }
}

export default new HistoryController();
