import forms from "../forms/index.ts";
import SharedBillsService from "../services/SharedBillsService.ts";
import { BaseController, type Handler } from "./BaseController.ts";

/** "Contas da barbearia" (shared): every partner sees; only who recorded something changes it. */
class SharedBillsController extends BaseController {
  get routes() {
    return {
      overview: "/shared",
      balance: "/shared/balance",
      expenses: "/shared/expenses",
      expense: "/shared/expenses/:id",
      bills: "/shared/fixed-bills",
      bill: "/shared/fixed-bills/:id",
      payBill: "/shared/fixed-bills/:id/pay",
      skipBill: "/shared/fixed-bills/:id/skip",
      unskipBill: "/shared/fixed-bills/:id/unskip",
      settlements: "/shared/settlements",
      settlement: "/shared/settlements/:id",
    };
  }

  overview(): Handler {
    return async (req, res) => {
      this.ok(res, await SharedBillsService.overview(this.scope(req), this.input(req, forms.bills.Month).query.month));
    };
  }

  balance(): Handler {
    return async (req, res) => {
      this.ok(res, await SharedBillsService.balance(this.scope(req)));
    };
  }

  createExpense(): Handler {
    return async (req, res) => {
      this.created(res, await SharedBillsService.createExpense(this.scope(req), this.input(req, forms.bills.ExpenseCreate).body));
    };
  }

  getExpense(): Handler {
    return async (req, res) => {
      this.ok(res, await SharedBillsService.getExpense(this.scope(req), this.input(req, forms.shared.ById).params.id));
    };
  }

  updateExpense(): Handler {
    return async (req, res) => {
      const { params, body } = this.input(req, forms.bills.ExpenseUpdate);
      this.ok(res, await SharedBillsService.updateExpense(this.scope(req), params.id, body));
    };
  }

  removeExpense(): Handler {
    return async (req, res) => {
      await SharedBillsService.removeExpense(this.scope(req), this.input(req, forms.shared.ById).params.id);
      this.noContent(res);
    };
  }

  listBills(): Handler {
    return async (req, res) => {
      this.ok(res, await SharedBillsService.allBills(this.scope(req)));
    };
  }

  createBill(): Handler {
    return async (req, res) => {
      this.created(res, await SharedBillsService.createBill(this.scope(req), this.input(req, forms.bills.FixedBillCreate).body));
    };
  }

  updateBill(): Handler {
    return async (req, res) => {
      const { params, body } = this.input(req, forms.bills.FixedBillUpdate);
      this.ok(res, await SharedBillsService.updateBill(this.scope(req), params.id, body));
    };
  }

  removeBill(): Handler {
    return async (req, res) => {
      await SharedBillsService.removeBill(this.scope(req), this.input(req, forms.shared.ById).params.id);
      this.noContent(res);
    };
  }

  skipBill(): Handler {
    return async (req, res) => {
      const { params, body } = this.input(req, forms.bills.FixedBillSkip);
      this.ok(res, await SharedBillsService.skipBill(this.scope(req), params.id, body.month));
    };
  }

  unskipBill(): Handler {
    return async (req, res) => {
      const { params, body } = this.input(req, forms.bills.FixedBillSkip);
      await SharedBillsService.unskipBill(this.scope(req), params.id, body.month);
      this.noContent(res);
    };
  }

  payBill(): Handler {
    return async (req, res) => {
      const { params, body } = this.input(req, forms.bills.FixedBillPay);
      this.created(res, await SharedBillsService.payBill(this.scope(req), params.id, body));
    };
  }

  createSettlement(): Handler {
    return async (req, res) => {
      this.created(res, await SharedBillsService.createSettlement(this.scope(req), this.input(req, forms.bills.SettlementCreate).body));
    };
  }

  removeSettlement(): Handler {
    return async (req, res) => {
      await SharedBillsService.removeSettlement(this.scope(req), this.input(req, forms.shared.ById).params.id);
      this.noContent(res);
    };
  }
}

export default new SharedBillsController();
