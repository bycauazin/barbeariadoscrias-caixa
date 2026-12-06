import type { Prisma } from "@prisma/client";
import type { DaoOptions } from "../database/types.ts";
import { civilDateToDb } from "../utils/dateUtils.ts";
import { ShopDataDao, shopFilter, type ShopScope } from "./ScopedDao.ts";

const WITH_SHARES = {
  shares: { orderBy: { userName: "asc" }, select: { userId: true, userName: true, shareCents: true } },
} satisfies Prisma.ShopExpenseInclude;

/** An expense with each partner's part. */
export type ExpenseWithShares = Prisma.ShopExpenseGetPayload<{ include: typeof WITH_SHARES }>;

/** The shop's shared expenses (every partner sees them). */
class ShopExpenseDao extends ShopDataDao<"shopExpense"> {
  constructor() {
    super("shopExpense");
  }

  findWithShares(scope: ShopScope, id: string, options: DaoOptions = {}): Promise<ExpenseWithShares | null> {
    return this.db(options).shopExpense.findFirst({ where: { id, ...shopFilter(scope) }, include: WITH_SHARES });
  }

  /** Expenses dated between two civil dates (inclusive), newest first. */
  listBetween(scope: ShopScope, from: string, to: string, options: DaoOptions = {}): Promise<ExpenseWithShares[]> {
    return this.db(options).shopExpense.findMany({
      where: { ...shopFilter(scope), date: { gte: civilDateToDb(from), lte: civilDateToDb(to) } },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      include: WITH_SHARES,
    });
  }

  /** Every expense of the shop, only what the balance needs. */
  forBalance(scope: ShopScope, options: DaoOptions = {}) {
    return this.db(options).shopExpense.findMany({
      where: shopFilter(scope),
      select: { paidById: true, amountCents: true, shares: { select: { userId: true, shareCents: true } } },
    });
  }

  /** The payments of fixed bills in one month. */
  /** The latest month a fixed bill was paid ("YYYY-MM"), or null. */
  async lastBillMonth(scope: ShopScope, fixedBillId: string, options: DaoOptions = {}): Promise<string | null> {
    const row = await this.db(options).shopExpense.findFirst({ where: { ...shopFilter(scope), fixedBillId }, orderBy: { billMonth: "desc" }, select: { billMonth: true } });
    return row?.billMonth ?? null;
  }

  paymentsOfMonth(scope: ShopScope, month: string, options: DaoOptions = {}) {
    return this.db(options).shopExpense.findMany({ where: { ...shopFilter(scope), billMonth: month, fixedBillId: { not: null } } });
  }
}

export default new ShopExpenseDao();
