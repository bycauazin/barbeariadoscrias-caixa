import HistoryService from "../services/HistoryService.js";
import { BaseController } from "./BaseController.js";

/** "Histórico": my actions (`?scope=me`) or the shop's (`?scope=shop`), each one undoable by its author. */
class HistoryController extends BaseController {
  get routes() {
    return {
      base: "/history",
      undo: "/history/:id/undo",
      undoFrom: "/history/:id/undo-from",
    };
  }

  list() {
    return async (req, res) => this.ok(res, await HistoryService.list(this.scope(req), req.validated.query.scope));
  }

  undo() {
    return async (req, res) => this.ok(res, await HistoryService.undo(this.scope(req), req.validated.params.id));
  }

  undoFrom() {
    return async (req, res) => this.ok(res, await HistoryService.undoFrom(this.scope(req), req.validated.params.id));
  }
}

export default new HistoryController();
