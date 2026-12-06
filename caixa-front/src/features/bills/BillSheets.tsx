import { Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { useToast } from "@/components/ui/Toast";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { EXPENSE_CATEGORIES, formatMonth } from "@/lib/expenses";
import { formatBRL } from "@/lib/money";
import { PAYMENT_METHODS } from "@/lib/payments";
import type { ExpenseCategory, MonthBill, PaymentMethod, SharedBalance, SharedExpense } from "@/types/api";

type Errors = Record<string, string | undefined>;

/** Field errors from the API next to the fields; anything else in a toast. */
function useSubmit(onDone: () => void) {
  const toast = useToast();
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  async function submit(run: () => Promise<unknown>, success: string) {
    setSaving(true);
    setErrors({});
    try {
      await run();
      toast.success(success);
      onDone();
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fields).length > 0) setErrors(error.fields);
      else toast.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return { errors, saving, submit };
}

/**
 * Lançar (or fix) a shared expense. The payer is always you; it is split in
 * equal parts among the partners active on the date (the extra cent stays
 * with you). Only who launched it edits it.
 */
export function ExpenseSheet({ expense, today, partners, onClose, onSaved }: { expense?: SharedExpense | undefined; today: string; partners: number; onClose: () => void; onSaved: () => void }) {
  const [description, setDescription] = useState(expense?.description ?? "");
  const [category, setCategory] = useState<ExpenseCategory>((expense?.category as ExpenseCategory | undefined) ?? "BLADES");
  const [amountCents, setAmount] = useState(expense?.amountCents ?? 0);
  const [date, setDate] = useState(expense?.date ?? today);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { errors, saving, submit } = useSubmit(onSaved);
  const toast = useToast();

  function save(event: FormEvent) {
    event.preventDefault();
    const body = { description: description.trim(), category, amountCents, date };
    void submit(
      () => api(expense ? `/shared/expenses/${expense.id}` : "/shared/expenses", { method: expense ? "PUT" : "POST", body }),
      expense ? "Despesa atualizada." : `Despesa lançada: ${formatBRL(amountCents)}.`,
    );
  }

  async function remove() {
    if (!expense) return;
    try {
      await api(`/shared/expenses/${expense.id}`, { method: "DELETE" });
      toast.success("Despesa excluída.");
      onSaved();
    } catch (error) {
      toast.error((error as Error).message);
      setConfirmDelete(false);
    }
  }

  const share = partners > 0 ? Math.floor(amountCents / partners) : amountCents;
  return (
    <Dialog
      open
      onClose={onClose}
      title={expense ? "Editar despesa" : "Lançar despesa da barbearia"}
      description="Você pagou; a despesa é dividida em partes iguais entre os sócios."
      footer={
        <>
          {expense && (
            <Button variant="danger-ghost" onClick={() => setConfirmDelete(true)} className="mr-auto">
              <Trash2 className="size-4" aria-hidden /> Excluir
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="expense-form" loading={saving} disabled={amountCents <= 0 || !description.trim()}>
            Salvar
          </Button>
        </>
      }
    >
      <form id="expense-form" onSubmit={save} className="flex flex-col gap-4">
        <Field label="O que foi" error={errors.description}>
          {(p) => <Input {...p} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={80} placeholder="Ex.: Lâminas, pomada, conta de luz" />}
        </Field>
        <Field label="Categoria" error={errors.category}>
          {(p) => (
            <Select {...p} value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)}>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Valor" error={errors.amountCents}>
            {(p) => <MoneyInput {...p} value={amountCents} onChange={setAmount} />}
          </Field>
          <Field label="Data" error={errors.date}>
            {(p) => <Input {...p} type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />}
          </Field>
        </div>
        {amountCents > 0 && partners > 1 && (
          <p className="rounded-sm bg-shared-soft px-3 py-2 text-[13.5px] text-shared-text">
            Cada sócio fica com cerca de <span className="num font-[620]">{formatBRL(share)}</span> ({partners} sócios).
          </p>
        )}
      </form>
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={remove}
        title="Excluir esta despesa?"
        description="Ela sai da divisão e o saldo entre os sócios é recalculado. Dá para desfazer no Histórico."
      />
    </Dialog>
  );
}

/**
 * "Eu paguei" a fixed bill of the month: it becomes that month's expense,
 * split among the partners. Or "Não houve este mês" (the bill did not come):
 * it stops showing as "a pagar" in that month.
 */
export function PayBillSheet({ bill, month, today, onClose, onSaved }: { bill: MonthBill; month: string; today: string; onClose: () => void; onSaved: () => void }) {
  const [amountCents, setAmount] = useState(bill.currentAmountCents);
  const [date, setDate] = useState(today.startsWith(month) ? today : bill.dueDate < today ? bill.dueDate : today);
  const { errors, saving, submit } = useSubmit(onSaved);
  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={`Eu paguei: ${bill.name}`}
      description={`Conta de ${formatMonth(month)}. Vira a despesa do mês, dividida entre os sócios.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            loading={saving}
            disabled={amountCents <= 0}
            onClick={() => submit(() => api(`/shared/fixed-bills/${bill.id}/pay`, { method: "POST", body: { month, amountCents, date } }), `${bill.name} marcada como paga.`)}
          >
            Eu paguei
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor pago" error={errors.amountCents} hint={amountCents !== bill.currentAmountCents ? "Só este mês muda." : undefined}>
          {(p) => <MoneyInput {...p} value={amountCents} onChange={setAmount} />}
        </Field>
        <Field label="Data" error={errors.date}>
          {(p) => <Input {...p} type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />}
        </Field>
      </div>
      {errors.month && <p className="mt-2 text-[13px] text-negative">{errors.month}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-rule pt-3">
        <span className="text-[13px] text-muted">A conta não veio neste mês?</span>
        <button
          type="button"
          disabled={saving}
          onClick={() => submit(() => api(`/shared/fixed-bills/${bill.id}/skip`, { method: "POST", body: { month } }), `Marcado: não houve ${bill.name} em ${formatMonth(month)}.`)}
          className="min-h-11 rounded-sm px-1 text-[13.5px] font-[600] text-shared-text underline-offset-4 hover:underline disabled:opacity-50"
        >
          Não houve este mês
        </button>
      </div>
    </Dialog>
  );
}

/** "Acerto": you paid a partner, or a partner paid you. It cuts the balance. */
export function SettlementSheet({ balance, today, onClose, onSaved }: { balance: SharedBalance; today: string; onClose: () => void; onSaved: () => void }) {
  const others = balance.partners.filter((p) => !p.isMe && p.active);
  // Start from what the balance says: who owes whom, and how much.
  const suggested = balance.debts.find((d) => d.from.isMe || d.to.isMe);
  const [partnerId, setPartnerId] = useState(suggested ? (suggested.from.isMe ? suggested.to.id : suggested.from.id) : (others[0]?.id ?? ""));
  const [direction, setDirection] = useState<"PAID" | "RECEIVED">(suggested && !suggested.from.isMe ? "RECEIVED" : "PAID");
  const [amountCents, setAmount] = useState(suggested?.amountCents ?? 0);
  const [method, setMethod] = useState<PaymentMethod>("PIX");
  const [date, setDate] = useState(today);
  const { errors, saving, submit } = useSubmit(onSaved);
  const partner = others.find((p) => p.id === partnerId);
  // What the balance says between me and this partner, in the direction chosen: warn when the acerto goes past it.
  const owed =
    balance.debts.find((d) => (direction === "PAID" ? d.from.isMe && d.to.id === partnerId : d.to.isMe && d.from.id === partnerId))?.amountCents ?? 0;
  const over = partner && amountCents > owed ? amountCents - owed : 0;

  return (
    <Dialog
      open
      onClose={onClose}
      title="Registrar acerto"
      description="Quando um sócio paga o outro para acertar as contas da barbearia."
      focusField={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            loading={saving}
            disabled={!partnerId || amountCents <= 0}
            onClick={() => submit(() => api("/shared/settlements", { method: "POST", body: { partnerId, direction, amountCents, paymentMethod: method, date } }), "Acerto registrado.")}
          >
            Registrar
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div role="radiogroup" aria-label="Quem pagou" className="grid grid-cols-2 gap-1 rounded-sm bg-sunk p-1">
          {(["PAID", "RECEIVED"] as const).map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={direction === d}
              onClick={() => setDirection(d)}
              className={cn("min-h-12 rounded-sm px-3 text-[14px] transition-colors", direction === d ? "bg-paper font-[620] text-ink shadow-sm" : "text-muted hover:text-ink")}
            >
              {d === "PAID" ? "Eu paguei" : "Eu recebi"}
            </button>
          ))}
        </div>
        {others.length > 1 ? (
          <Field label={direction === "PAID" ? "Para quem" : "De quem"} error={errors.partnerId}>
            {(p) => (
              <Select {...p} value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
                {others.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : (
          <p className="text-[14px] text-muted">
            {direction === "PAID" ? "Para" : "De"} <span className="font-[600] text-ink">{partner?.name ?? "—"}</span>
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Valor" error={errors.amountCents}>
            {(p) => <MoneyInput {...p} value={amountCents} onChange={setAmount} />}
          </Field>
          <Field label="Data" error={errors.date}>
            {(p) => <Input {...p} type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />}
          </Field>
        </div>
        <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Forma">
          {PAYMENT_METHODS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={method === key}
              onClick={() => setMethod(key)}
              className={cn(
                "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-sm border text-[12.5px] transition-colors",
                method === key ? "border-ink bg-ink text-bg font-[600]" : "border-field text-muted hover:text-ink",
              )}
            >
              <Icon className="size-4" aria-hidden /> {label}
            </button>
          ))}
        </div>
        {errors.paymentMethod && <p className="text-[13px] text-negative">{errors.paymentMethod}</p>}
        {over > 0 && partner && (
          <p role="status" className="rounded-sm bg-sunk px-3 py-2.5 text-[13.5px] text-ink-2">
            {owed === 0
              ? direction === "PAID"
                ? `Hoje você não deve nada a ${partner.name}. Com esse acerto, ${partner.name} passa a te dever ${formatBRL(over)}.`
                : `Hoje ${partner.name} não te deve nada. Com esse acerto, você passa a dever ${formatBRL(over)} a ${partner.name}.`
              : direction === "PAID"
                ? `Você deve ${formatBRL(owed)} a ${partner.name}. Pagando ${formatBRL(amountCents)}, ${partner.name} passa a te dever ${formatBRL(over)}.`
                : `${partner.name} te deve ${formatBRL(owed)}. Recebendo ${formatBRL(amountCents)}, você passa a dever ${formatBRL(over)} a ${partner.name}.`}{" "}
            Confira o valor.
          </p>
        )}
      </div>
    </Dialog>
  );
}
