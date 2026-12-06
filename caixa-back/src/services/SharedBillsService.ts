import type { ExpenseCategory, FixedBill, PaymentMethod, Settlement } from "@prisma/client";
import ExpenseShareDao from "../daos/ExpenseShareDao.ts";
import FixedBillDao from "../daos/FixedBillDao.ts";
import FixedBillSkipDao from "../daos/FixedBillSkipDao.ts";
import SettlementDao from "../daos/SettlementDao.ts";
import ShopExpenseDao, { type ExpenseWithShares } from "../daos/ShopExpenseDao.ts";
import ShopMemberDao from "../daos/ShopMemberDao.ts";
import { withTransaction } from "../database/transaction.ts";
import type { Tx } from "../database/types.ts";
import { EXPENSE_CATEGORY_LABELS, FIXED_BILLS_MAX, PAYMENT_LABELS, SHARED_MAX_DAYS_BACK } from "../shared/constants.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError, isUniqueViolation } from "../shared/errors.ts";
import type { MemberScope, ShopScope } from "../shared/scope.ts";
import { localDateTime } from "../utils/appointmentUtils.ts";
import { addDays, civilDateToDb, daysInMonth, dbToCivilDate, isYearMonth } from "../utils/dateUtils.ts";
import { formatBRL } from "../utils/moneyUtils.ts";
import { activeOn, netBalances, simplifyDebts, splitEqually } from "../utils/splitUtils.ts";
import { notifyPartners } from "./telegram/notify.ts";

export type ExpenseInput = { description: string; category: ExpenseCategory; amountCents: number; date?: string | undefined };
export type FixedBillInput = { name: string; category: ExpenseCategory; amountCents: number; dueDay: number; startMonth?: string | undefined };
export type FixedBillChanges = Partial<Omit<FixedBillInput, "startMonth">> & { active?: boolean | undefined; endMonth?: string | null | undefined };
export type PayBillInput = { month?: string | undefined; amountCents?: number | undefined; date?: string | undefined };
export type SettlementInput = { partnerId: string; direction: "PAID" | "RECEIVED"; amountCents: number; paymentMethod: PaymentMethod; date?: string | undefined };

const fieldError = (field: string, message: string) => new ValidationError("Verifique os campos destacados.", { [field]: message });
const expenseNotFound = () => new NotFoundError("Despesa não encontrada.");
const billNotFound = () => new NotFoundError("Conta fixa não encontrada.");
const settlementNotFound = () => new NotFoundError("Acerto não encontrado.");
const onlyAuthor = (what: string) => new ForbiddenError(`Só quem lançou ${what} pode mudar ou desfazer. Combine com seu sócio.`);
const alreadyInSettlement = () =>
  new ConflictError("Essa despesa já entrou num acerto entre os sócios e não muda mais. Para corrigir, lance uma nova despesa ou um acerto.");

/** A month "YYYY-MM" as the screens say it: "03/2027". */
const monthText = (month: string) => `${month.slice(5, 7)}/${month.slice(0, 4)}`;

/** A fixed bill is due in a month when it started, was not closed and did not end before it. */
const dueIn = (bill: FixedBill, month: string) => bill.active && bill.startMonth <= month && (!bill.endMonth || month <= bill.endMonth);

/** The civil date of an instant in the shop's time zone. */
const dayIn = (timezone: string, instant: Date) => localDateTime(timezone, instant).date;

/** The due day inside a month (31 in February → the 28th or 29th). */
const dueDateIn = (month: string, dueDay: number): string => {
  const [y, m] = month.split("-").map(Number);
  const day = Math.min(dueDay, daysInMonth(y ?? 2000, m ?? 1));
  return `${month}-${String(day).padStart(2, "0")}`;
};

const monthRange = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return { from: `${month}-01`, to: `${month}-${String(daysInMonth(y ?? 2000, m ?? 1)).padStart(2, "0")}` };
};

const expenseDto = (e: ExpenseWithShares, me: string) => ({
  id: e.id,
  description: e.description,
  category: e.category,
  amountCents: e.amountCents,
  date: dbToCivilDate(e.date),
  paidBy: { id: e.paidById, name: e.paidByName, isMe: e.paidById === me },
  fixedBillId: e.fixedBillId,
  billMonth: e.billMonth,
  shares: e.shares.map((s) => ({ name: s.userName, isMe: s.userId === me, shareCents: s.shareCents })),
  myShareCents: e.shares.find((s) => s.userId === me)?.shareCents ?? 0,
  canEdit: e.paidById === me,
  createdAt: e.createdAt.toISOString(),
});

const settlementDto = (s: Settlement, me: string) => ({
  id: s.id,
  from: { id: s.fromUserId, name: s.fromName, isMe: s.fromUserId === me },
  to: { id: s.toUserId, name: s.toName, isMe: s.toUserId === me },
  amountCents: s.amountCents,
  date: dbToCivilDate(s.date),
  paymentMethod: s.paymentMethod,
  canEdit: s.createdById === me,
  createdAt: s.createdAt.toISOString(),
});

/**
 * "Contas da barbearia" (shared, like Splitwise): expenses paid by one
 * partner and split in equal parts among the partners active on the date,
 * fixed monthly bills, settlements and the balance between partners.
 *
 * Every partner sees all of it; only who recorded something edits or undoes
 * it. The payer of an expense is always the requester (from the session):
 * nobody records a payment in another partner's name. Nothing here ever
 * reads a barber's own appointments or totals.
 */
class SharedBillsService {
  today(scope: MemberScope): string {
    return localDateTime(scope.timezone).date;
  }

  /** A date for a shared record: default today, never in the future, not too old. */
  checkDate(scope: MemberScope, date: string | undefined, field = "date"): string {
    const today = this.today(scope);
    const day = date ?? today;
    if (day > today) throw fieldError(field, "A data não pode ser no futuro.");
    if (day < addDays(today, -SHARED_MAX_DAYS_BACK)) throw fieldError(field, "Data muito antiga.");
    return day;
  }

  /** Partners active on a civil date, with names (the split of an expense of that day). */
  async membersOn(scope: MemberScope, date: string, tx?: Tx) {
    const all = await ShopMemberDao.listAllWithDates(scope.shopId, { tx });
    return all
      .filter((m) => activeOn(date, dayIn(scope.timezone, m.joinedAt), m.leftAt ? dayIn(scope.timezone, m.leftAt) : null))
      .map((m) => ({ id: m.user.id, name: m.user.name }));
  }

  /** The rows of an expense's parts, split among the partners of its day (the payer keeps the extra cents). */
  async sharesFor(scope: MemberScope, amountCents: number, date: string, tx: Tx) {
    const members = await this.membersOn(scope, date, tx);
    if (!members.some((m) => m.id === scope.userId)) throw fieldError("date", "Nessa data você ainda não era sócio desta barbearia.");
    const names = new Map(members.map((m) => [m.id, m.name]));
    return splitEqually(amountCents, members.map((m) => m.id), scope.userId).map((s) => ({ userId: s.userId, userName: names.get(s.userId) ?? "", shareCents: s.shareCents }));
  }

  async myName(scope: MemberScope, tx?: Tx): Promise<string> {
    const me = (await ShopMemberDao.listActive(scope.shopId, { tx })).find((m) => m.user.id === scope.userId);
    if (!me) throw new Error("Requester is not an active partner.");
    return me.user.name;
  }

  // ───── Balance ─────

  /**
   * The balance between partners: each one's position and who pays whom
   * (simplified). Shared data: every partner sees all of it.
   */
  async balance(scope: MemberScope) {
    const [expenses, settlements, everyone] = await Promise.all([ShopExpenseDao.forBalance(scope), SettlementDao.forBalance(scope), ShopMemberDao.listAllWithDates(scope.shopId)]);
    const active = everyone.filter((m) => !m.leftAt).map((m) => m.user.id);
    const names = new Map(everyone.map((m) => [m.user.id, m.user.name]));
    const nets = netBalances(expenses, settlements, active);
    const debts = simplifyDebts(nets).map((d) => ({
      from: { id: d.from, name: names.get(d.from) ?? "Ex-sócio", isMe: d.from === scope.userId },
      to: { id: d.to, name: names.get(d.to) ?? "Ex-sócio", isMe: d.to === scope.userId },
      amountCents: d.amountCents,
    }));
    return {
      myNetCents: nets.get(scope.userId) ?? 0,
      partners: [...nets.entries()].map(([id, netCents]) => ({ id, name: names.get(id) ?? "Ex-sócio", isMe: id === scope.userId, active: active.includes(id), netCents })),
      debts,
    };
  }

  /** The requester's own position (0 = quitado). "Sair da barbearia" and "excluir conta" need it at zero. */
  async myNet(scope: ShopScope & { userId: string }, tx?: Tx): Promise<number> {
    const [expenses, settlements] = await Promise.all([ShopExpenseDao.forBalance(scope, { tx }), SettlementDao.forBalance(scope, { tx })]);
    return netBalances(expenses, settlements).get(scope.userId) ?? 0;
  }

  /** "Contas da barbearia" screen: the balance, this month's fixed bills, what each partner paid in the month. */
  async overview(scope: MemberScope, month?: string) {
    const ym = month ?? this.today(scope).slice(0, 7);
    const [balance, bills, expenses, settlements] = await Promise.all([this.balance(scope), this.listBills(scope, ym), this.listExpenses(scope, ym), this.listSettlements(scope, ym)]);
    const paidByPartner = new Map<string, { name: string; isMe: boolean; paidCents: number }>();
    for (const e of expenses) {
      const key = e.paidBy.id ?? e.paidBy.name;
      const slot = paidByPartner.get(key) ?? { name: e.paidBy.name, isMe: e.paidBy.isMe, paidCents: 0 };
      slot.paidCents += e.amountCents;
      paidByPartner.set(key, slot);
    }
    return {
      month: ym,
      today: this.today(scope),
      balance,
      bills,
      expenses,
      settlements,
      paidInMonth: [...paidByPartner.values()].sort((a, b) => Number(b.isMe) - Number(a.isMe) || a.name.localeCompare(b.name, "pt-BR")),
      totalInMonthCents: expenses.reduce((sum, e) => sum + e.amountCents, 0),
    };
  }

  // ───── Expenses ─────

  async listExpenses(scope: MemberScope, month: string) {
    const { from, to } = monthRange(month);
    return (await ShopExpenseDao.listBetween(scope, from, to)).map((e) => expenseDto(e, scope.userId));
  }

  async getExpense(scope: MemberScope, id: string) {
    const row = await ShopExpenseDao.findWithShares(scope, id);
    if (!row) throw expenseNotFound();
    return expenseDto(row, scope.userId);
  }

  /** "Eu paguei": a shared expense paid by the requester, split among the partners of its day. */
  async createExpense(scope: MemberScope, input: ExpenseInput, bill: { fixedBillId: string; billMonth: string } | null = null) {
    const date = this.checkDate(scope, input.date);
    const created = await withTransaction(async (tx) => {
      const shares = await this.sharesFor(scope, input.amountCents, date, tx);
      const expense = await ShopExpenseDao.create(
        scope,
        {
          paidById: scope.userId,
          paidByName: await this.myName(scope, tx),
          description: input.description,
          category: input.category,
          amountCents: input.amountCents,
          date: civilDateToDb(date),
          fixedBillId: bill?.fixedBillId ?? null,
          billMonth: bill?.billMonth ?? null,
        },
        { tx },
      );
      await ExpenseShareDao.createMany(scope, shares.map((s) => ({ ...s, expenseId: expense.id })), { tx });
      const row = await ShopExpenseDao.findWithShares(scope, expense.id, { tx });
      if (!row) throw new Error("Expense written in this transaction was not found.");
      return row;
    });
    const dto = expenseDto(created, scope.userId);
    this.tellPartners(scope, created.paidByName, bill ? `pagou <b>${escapeHtml(created.description)}</b>` : `lançou <b>${escapeHtml(created.description)}</b> (${EXPENSE_CATEGORY_LABELS[created.category]})`, dto);
    return dto;
  }

  /** Only the payer edits. Amount and date are frozen once a settlement came after it. */
  async updateExpense(scope: MemberScope, id: string, input: ExpenseInput) {
    const date = this.checkDate(scope, input.date);
    return withTransaction(async (tx) => {
      const current = await ShopExpenseDao.find(scope, id, { tx });
      if (!current) throw expenseNotFound();
      if (current.paidById !== scope.userId) throw onlyAuthor("a despesa");
      const moneyChanged = current.amountCents !== input.amountCents || dbToCivilDate(current.date) !== date;
      if (moneyChanged && (await SettlementDao.existsAfter(scope, current.createdAt, [], { tx }))) throw alreadyInSettlement();
      if (moneyChanged) {
        const shares = await this.sharesFor(scope, input.amountCents, date, tx);
        await ExpenseShareDao.deleteMany(scope, { expenseId: id }, { tx });
        await ExpenseShareDao.createMany(scope, shares.map((s) => ({ ...s, expenseId: id })), { tx });
      }
      await ShopExpenseDao.update(scope, id, { description: input.description, category: input.category, amountCents: input.amountCents, date: civilDateToDb(date) }, { tx });
      const row = await ShopExpenseDao.findWithShares(scope, id, { tx });
      if (!row) throw expenseNotFound();
      return expenseDto(row, scope.userId);
    });
  }

  /** Only the payer deletes it, and not after a settlement came (the parts go first: the Histórico brings it all back). */
  async removeExpense(scope: MemberScope, id: string): Promise<void> {
    await withTransaction(async (tx) => {
      const current = await ShopExpenseDao.find(scope, id, { tx });
      if (!current) throw expenseNotFound();
      if (current.paidById !== scope.userId) throw onlyAuthor("a despesa");
      if (await SettlementDao.existsAfter(scope, current.createdAt, [], { tx })) throw alreadyInSettlement();
      await ExpenseShareDao.deleteMany(scope, { expenseId: id }, { tx });
      await ShopExpenseDao.delete(scope, id, { tx });
    });
  }

  // ───── Fixed bills ─────

  /**
   * The fixed bills of a month: the ones that already started, active or paid
   * in it. Paid → the expense (who paid, how much); otherwise "a pagar" with
   * today's amount (a change of amount counts from then on).
   */
  async listBills(scope: MemberScope, month: string) {
    const [bills, payments, skips, active] = await Promise.all([
      FixedBillDao.list(scope),
      ShopExpenseDao.paymentsOfMonth(scope, month),
      FixedBillSkipDao.ofMonth(scope, month),
      ShopMemberDao.listActive(scope.shopId),
    ]);
    const activeIds = new Set(active.map((m) => m.user.id));
    const paidBy = new Map(payments.map((p) => [p.fixedBillId, p]));
    const skipped = new Map(skips.map((s) => [s.fixedBillId, s]));
    return bills
      .filter((b) => paidBy.has(b.id) || dueIn(b, month))
      .map((b) => {
        const payment = paidBy.get(b.id);
        const skip = payment ? undefined : skipped.get(b.id);
        return {
          id: b.id,
          name: b.name,
          category: b.category,
          amountCents: payment?.amountCents ?? b.amountCents,
          currentAmountCents: b.amountCents,
          dueDay: b.dueDay,
          dueDate: dueDateIn(month, b.dueDay),
          active: b.active,
          endMonth: b.endMonth,
          status: payment ? ("PAID" as const) : skip ? ("SKIPPED" as const) : ("PENDING" as const),
          skip: skip ? { isMe: skip.createdById === scope.userId, canUndo: !skip.createdById || skip.createdById === scope.userId || !activeIds.has(skip.createdById) } : null,
          payment: payment ? { expenseId: payment.id, paidByName: payment.paidByName, isMe: payment.paidById === scope.userId, date: dbToCivilDate(payment.date), amountCents: payment.amountCents } : null,
          canEdit: this.canEditBill(b, scope.userId, activeIds),
        };
      });
  }

  /** Every fixed bill (Configurações → Contas fixas). */
  async allBills(scope: MemberScope) {
    const [bills, active] = await Promise.all([FixedBillDao.list(scope), ShopMemberDao.listActive(scope.shopId)]);
    const activeIds = new Set(active.map((m) => m.user.id));
    return bills.map((b) => ({
      id: b.id,
      name: b.name,
      category: b.category,
      amountCents: b.amountCents,
      dueDay: b.dueDay,
      startMonth: b.startMonth,
      endMonth: b.endMonth,
      active: b.active,
      canEdit: this.canEditBill(b, scope.userId, activeIds),
    }));
  }

  /** Who registered it changes it; when they are no longer a partner, any partner can. */
  canEditBill(bill: FixedBill, userId: string, activeIds: ReadonlySet<string>): boolean {
    return bill.createdById === userId || !bill.createdById || !activeIds.has(bill.createdById);
  }

  async createBill(scope: MemberScope, input: FixedBillInput) {
    const startMonth = input.startMonth ?? this.today(scope).slice(0, 7);
    if (!isYearMonth(startMonth)) throw fieldError("startMonth", "Mês inválido.");
    if ((await FixedBillDao.count(scope)) >= FIXED_BILLS_MAX) throw new ConflictError(`No máximo ${FIXED_BILLS_MAX} contas fixas.`);
    const bill = await FixedBillDao.create(scope, { name: input.name, category: input.category, amountCents: input.amountCents, dueDay: input.dueDay, startMonth, createdById: scope.userId });
    return (await this.allBills(scope)).find((b) => b.id === bill.id);
  }

  /**
   * Changes a fixed bill. `endMonth` closes it after that month (the months
   * before it that were not paid still show as "a pagar"); null opens it
   * again. It cannot end before its first month or before a month already paid.
   */
  async updateBill(scope: MemberScope, id: string, changes: FixedBillChanges) {
    const bill = await this.editableBill(scope, id);
    const data = { ...changes };
    if (changes.endMonth !== undefined && changes.endMonth !== null) {
      if (changes.endMonth < bill.startMonth) throw fieldError("endMonth", `Essa conta começa em ${monthText(bill.startMonth)}.`);
      const lastPaid = await ShopExpenseDao.lastBillMonth(scope, bill.id);
      if (lastPaid && changes.endMonth < lastPaid) throw fieldError("endMonth", `Essa conta já foi paga em ${monthText(lastPaid)}. Encerre depois desse mês.`);
    }
    if (changes.endMonth === null || changes.active === true) {
      data.endMonth = null;
      data.active = true;
    }
    await FixedBillDao.update(scope, bill.id, data);
    return (await this.allBills(scope)).find((b) => b.id === id);
  }

  /**
   * A bill already paid some month is closed after the last month paid (the
   * screen picks another month through `endMonth`); one never paid is deleted
   * (its "não houve" months first, so Desfazer brings them back too).
   */
  async removeBill(scope: MemberScope, id: string): Promise<void> {
    await withTransaction(async (tx) => {
      const bill = await this.editableBill(scope, id, tx);
      const lastPaid = await ShopExpenseDao.lastBillMonth(scope, bill.id, { tx });
      if (lastPaid) {
        await FixedBillDao.update(scope, bill.id, { endMonth: lastPaid }, { tx });
      } else {
        await FixedBillSkipDao.deleteMany(scope, { fixedBillId: bill.id }, { tx });
        await FixedBillDao.delete(scope, bill.id, { tx });
      }
    });
  }

  /**
   * "Não houve este mês": the bill did not come that month (it stops showing
   * as "a pagar"). Any partner marks it; a paid month cannot be skipped.
   */
  async skipBill(scope: MemberScope, id: string, month: string) {
    const bill = await FixedBillDao.find(scope, id);
    if (!bill) throw billNotFound();
    if (!dueIn(bill, month)) throw fieldError("month", "Essa conta fixa não vale nesse mês.");
    if (month > this.today(scope).slice(0, 7)) throw fieldError("month", "Só dá para marcar meses que já chegaram.");
    const paid = (await ShopExpenseDao.paymentsOfMonth(scope, month)).find((p) => p.fixedBillId === bill.id);
    if (paid) throw new ConflictError(`${paid.paidById === scope.userId ? "Você" : paid.paidByName} já pagou essa conta em ${monthText(month)}. Para desfazer, apague o pagamento.`);
    if (await FixedBillSkipDao.findOne(scope, bill.id, month)) throw new ConflictError(`Já está marcado que não houve “${bill.name}” em ${monthText(month)}.`);
    try {
      const row = await FixedBillSkipDao.create(scope, { fixedBillId: bill.id, month, billName: bill.name, createdById: scope.userId });
      return { fixedBillId: row.fixedBillId, month: row.month };
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictError(`Já está marcado que não houve “${bill.name}” em ${monthText(month)}.`);
      throw error;
    }
  }

  /** Undoes "não houve": the month is "a pagar" again. Who marked it undoes it (anyone, if they left). */
  async unskipBill(scope: MemberScope, id: string, month: string): Promise<void> {
    await withTransaction(async (tx) => {
      const skip = await FixedBillSkipDao.findOne(scope, id, month, { tx });
      if (!skip) throw new NotFoundError("Esse mês não estava marcado.");
      const active = new Set((await ShopMemberDao.listActive(scope.shopId, { tx })).map((m) => m.user.id));
      if (skip.createdById && skip.createdById !== scope.userId && active.has(skip.createdById)) throw new ForbiddenError("Só quem marcou que não houve essa conta pode desmarcar. Combine com seu sócio.");
      await FixedBillSkipDao.delete(scope, skip.id, { tx });
    });
  }

  async editableBill(scope: MemberScope, id: string, tx?: Tx): Promise<FixedBill> {
    const bill = await FixedBillDao.find(scope, id, { tx });
    if (!bill) throw billNotFound();
    const active = new Set((await ShopMemberDao.listActive(scope.shopId, { tx })).map((m) => m.user.id));
    if (!this.canEditBill(bill, scope.userId, active)) throw onlyAuthor("a conta fixa");
    return bill;
  }

  /** "Eu paguei" a fixed bill of a month: becomes that month's expense (one payment per month). */
  async payBill(scope: MemberScope, id: string, input: PayBillInput) {
    const month = input.month ?? this.today(scope).slice(0, 7);
    if (!isYearMonth(month)) throw fieldError("month", "Mês inválido.");
    const bill = await FixedBillDao.find(scope, id);
    if (!bill) throw billNotFound();
    if (!bill.active || (bill.endMonth && month > bill.endMonth)) throw new ConflictError("Essa conta fixa foi encerrada.");
    if (bill.startMonth > month) throw fieldError("month", "Essa conta fixa começa depois desse mês.");
    if (await FixedBillSkipDao.findOne(scope, bill.id, month)) throw new ConflictError(`Está marcado que não houve “${bill.name}” em ${monthText(month)}. Desmarque antes de pagar.`);
    const existing = (await ShopExpenseDao.paymentsOfMonth(scope, month)).find((p) => p.fixedBillId === bill.id);
    if (existing) throw new ConflictError(`${existing.paidById === scope.userId ? "Você" : existing.paidByName} já pagou essa conta neste mês.`);
    try {
      return await this.createExpense(
        scope,
        { description: bill.name, category: bill.category, amountCents: input.amountCents ?? bill.amountCents, date: input.date },
        { fixedBillId: bill.id, billMonth: month },
      );
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictError("Essa conta acabou de ser paga por outro sócio.");
      throw error;
    }
  }

  // ───── Settlements ─────

  async listSettlements(scope: MemberScope, month: string) {
    const { from, to } = monthRange(month);
    return (await SettlementDao.listBetween(scope, from, to)).map((s) => settlementDto(s, scope.userId));
  }

  /** "Acerto": I paid a partner, or a partner paid me. The partner must be an active partner of the shop. */
  async createSettlement(scope: MemberScope, input: SettlementInput) {
    const date = this.checkDate(scope, input.date);
    if (input.partnerId === scope.userId) throw fieldError("partnerId", "Escolha o outro sócio.");
    const members = await ShopMemberDao.listActive(scope.shopId);
    const partner = members.find((m) => m.user.id === input.partnerId)?.user;
    const me = members.find((m) => m.user.id === scope.userId)?.user;
    if (!partner || !me) throw fieldError("partnerId", "Sócio não encontrado.");
    const [from, to] = input.direction === "PAID" ? [me, partner] : [partner, me];
    const row = await SettlementDao.create(scope, {
      fromUserId: from.id,
      fromName: from.name,
      toUserId: to.id,
      toName: to.name,
      amountCents: input.amountCents,
      date: civilDateToDb(date),
      paymentMethod: input.paymentMethod,
      createdById: scope.userId,
    });
    notifyPartners(scope, `🤝 <b>${escapeHtml(me.name)}</b> registrou um acerto: ${escapeHtml(from.name)} pagou <b>${formatBRL(row.amountCents)}</b> a ${escapeHtml(to.name)} (${PAYMENT_LABELS[row.paymentMethod]}).`);
    return settlementDto(row, scope.userId);
  }

  async removeSettlement(scope: MemberScope, id: string): Promise<void> {
    await withTransaction(async (tx) => {
      const row = await SettlementDao.find(scope, id, { tx });
      if (!row) throw settlementNotFound();
      if (row.createdById !== scope.userId) throw onlyAuthor("o acerto");
      await SettlementDao.delete(scope, id, { tx });
    });
  }

  // ───── helpers ─────

  /** The Telegram notice to the other partners: shared data only (the expense and each one's part of it). */
  tellPartners(scope: MemberScope, authorName: string, what: string, expense: ReturnType<typeof expenseDto>): void {
    const parts = expense.shares.length > 1 ? `, dividido entre ${expense.shares.length} (${formatBRL(Math.min(...expense.shares.map((s) => s.shareCents)))} cada)` : "";
    notifyPartners(scope, `🧾 <b>${escapeHtml(authorName)}</b> ${what}: <b>${formatBRL(expense.amountCents)}</b>${parts}.`);
  }
}

/** Text that goes inside Telegram's HTML. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export default new SharedBillsService();
