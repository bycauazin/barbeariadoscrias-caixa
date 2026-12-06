import { z } from "zod";
import { EXPENSE_CATEGORIES, EXPENSE_DESCRIPTION_MAX, FIXED_BILL_NAME_MAX, PAYMENT_METHODS } from "../../shared/constants.ts";
import { isYearMonth } from "../../utils/dateUtils.ts";
import { BaseForm, type FormInput } from "../BaseForm.ts";
import { civilDateSchema, idParams, positiveCentsSchema } from "../shared/schemas.ts";

/**
 * Contas da barbearia. The shop and the payer never come from here: they come
 * from the session (req.scope). Bodies are strict: an unknown field (a shopId,
 * a paidById…) is refused.
 */
const category = z.enum(EXPENSE_CATEGORIES, { error: "Escolha a categoria." });
const text = (max: number, what: string) =>
  z
    .string({ error: `Informe ${what}.` })
    .trim()
    .min(1, { error: `Informe ${what}.` })
    .max(max, { error: `Use no máximo ${max} caracteres.` });
const yearMonth = z.string().refine(isYearMonth, { error: "Mês inválido." });

const expenseBody = z.strictObject({
  description: text(EXPENSE_DESCRIPTION_MAX, "a descrição"),
  category,
  amountCents: positiveCentsSchema,
  date: civilDateSchema.optional(),
});

export class ExpenseCreate extends BaseForm {
  static override get schemas() {
    return { body: expenseBody };
  }
}

export class ExpenseUpdate extends BaseForm {
  static override get schemas() {
    return { params: idParams, body: expenseBody };
  }
}

/** `?month=YYYY-MM` (default: this month in the shop's time zone). */
export class SharedMonth extends BaseForm {
  static override get schemas() {
    return { query: z.object({ month: yearMonth.optional() }) };
  }
}

const billFields = {
  name: text(FIXED_BILL_NAME_MAX, "o nome"),
  category,
  amountCents: positiveCentsSchema,
  dueDay: z.number({ error: "Informe o dia do vencimento." }).int().min(1, { error: "Dia de 1 a 31." }).max(31, { error: "Dia de 1 a 31." }),
};

export class FixedBillCreate extends BaseForm {
  static override get schemas() {
    return { body: z.strictObject({ ...billFields, startMonth: yearMonth.optional() }) };
  }
}

export class FixedBillUpdate extends BaseForm {
  static override get schemas() {
    return { params: idParams, body: z.strictObject({ ...billFields, active: z.boolean(), endMonth: yearMonth.nullable() }).partial() };
  }
}

export class FixedBillPay extends BaseForm {
  static override get schemas() {
    return { params: idParams, body: z.strictObject({ month: yearMonth.optional(), amountCents: positiveCentsSchema.optional(), date: civilDateSchema.optional() }) };
  }
}

/** "Não houve este mês" (and undoing it): the month of the bill. */
export class FixedBillSkip extends BaseForm {
  static override get schemas() {
    return { params: idParams, body: z.strictObject({ month: yearMonth }) };
  }
}

export class SettlementCreate extends BaseForm {
  static override get schemas() {
    return {
      body: z.strictObject({
        partnerId: z.uuid({ error: "Escolha o sócio." }),
        direction: z.enum(["PAID", "RECEIVED"], { error: "Quem pagou a quem?" }),
        amountCents: positiveCentsSchema,
        paymentMethod: z.enum(PAYMENT_METHODS, { error: "Escolha a forma de pagamento." }),
        date: civilDateSchema.optional(),
      }),
    };
  }
}

export type ExpenseRequest = FormInput<typeof ExpenseCreate>;
export type FixedBillRequest = FormInput<typeof FixedBillCreate>;
export type FixedBillUpdateRequest = FormInput<typeof FixedBillUpdate>;
export type FixedBillPayRequest = FormInput<typeof FixedBillPay>;
export type FixedBillSkipRequest = FormInput<typeof FixedBillSkip>;
export type SettlementRequest = FormInput<typeof SettlementCreate>;
