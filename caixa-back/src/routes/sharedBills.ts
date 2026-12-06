import { Router } from "express";
import SharedBillsController from "../controllers/SharedBillsController.ts";
import forms from "../forms/index.ts";
import { requireAuth } from "../middlewares/auth.ts";
import { requireShopMember } from "../middlewares/shop.ts";

/**
 * "Contas da barbearia" (shared). Mounted after recordHistory: every change
 * goes to the shop's history (the "mural"). The shop and the payer come from
 * the session; only the author changes or undoes a record (403 otherwise).
 */
const router = Router();
const { routes } = SharedBillsController;
const member = [requireAuth, requireShopMember];

router.get(routes.overview, ...member, forms.bills.Month.validate, SharedBillsController.overview());
router.get(routes.balance, ...member, SharedBillsController.balance());
router.post(routes.expenses, ...member, forms.bills.ExpenseCreate.validate, SharedBillsController.createExpense());
router.get(routes.expense, ...member, forms.shared.ById.validate, SharedBillsController.getExpense());
router.put(routes.expense, ...member, forms.bills.ExpenseUpdate.validate, SharedBillsController.updateExpense());
router.delete(routes.expense, ...member, forms.shared.ById.validate, SharedBillsController.removeExpense());
router.get(routes.bills, ...member, SharedBillsController.listBills());
router.post(routes.bills, ...member, forms.bills.FixedBillCreate.validate, SharedBillsController.createBill());
router.patch(routes.bill, ...member, forms.bills.FixedBillUpdate.validate, SharedBillsController.updateBill());
router.delete(routes.bill, ...member, forms.shared.ById.validate, SharedBillsController.removeBill());
router.post(routes.payBill, ...member, forms.bills.FixedBillPay.validate, SharedBillsController.payBill());
router.post(routes.skipBill, ...member, forms.bills.FixedBillSkip.validate, SharedBillsController.skipBill());
router.post(routes.unskipBill, ...member, forms.bills.FixedBillSkip.validate, SharedBillsController.unskipBill());
router.post(routes.settlements, ...member, forms.bills.SettlementCreate.validate, SharedBillsController.createSettlement());
router.delete(routes.settlement, ...member, forms.shared.ById.validate, SharedBillsController.removeSettlement());

export default router;
