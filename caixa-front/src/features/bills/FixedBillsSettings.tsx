import { CalendarClock, Plus } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Badge, PageHeader } from "@/components/ui/Layout";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { api, ApiError } from "@/lib/api";
import { categoryOf, EXPENSE_CATEGORIES, formatMonth } from "@/lib/expenses";
import { formatBRL } from "@/lib/money";
import { useApi } from "@/lib/use-api";
import type { ExpenseCategory, FixedBill, FixedBillList } from "@/types/api";

/**
 * Configurações → Contas fixas (shared): aluguel, internet, luz… Each shows
 * up every month as "a pagar" in Contas da barbearia. A new amount counts
 * from then on (months already paid keep theirs). Only who registered a bill
 * changes it; one already paid is closed, not deleted. "Encerrar" picks the
 * last month it shows (the unpaid months before it stay "a pagar"); a closed
 * bill can be opened again.
 */

/** This month on this device, "YYYY-MM" (a default for the month field; the API checks it). */
const thisMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};
const isClosed = (b: FixedBill) => !b.active || Boolean(b.endMonth && b.endMonth < thisMonth());
export function FixedBillsSettings() {
  const { data, error, reload } = useApi<FixedBillList>("/shared/fixed-bills");
  const [editing, setEditing] = useState<{ bill?: FixedBill } | null>(null);
  const active = (data ?? []).filter((b) => !isClosed(b));
  const closed = (data ?? []).filter(isClosed);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Contas fixas"
        description="Contas que se repetem todo mês. Elas aparecem em Contas da barbearia como “a pagar”; quem pagar toca em “Eu paguei” e a conta vira a despesa do mês, dividida entre os sócios."
        actions={
          <Button onClick={() => setEditing({})}>
            <Plus className="size-4" aria-hidden /> Nova conta fixa
          </Button>
        }
      />
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? (
        <Skeleton className="h-48" />
      ) : active.length === 0 && closed.length === 0 ? (
        <EmptyState icon={CalendarClock} title="Nenhuma conta fixa" description="Comece pelo aluguel: valor e dia do vencimento." />
      ) : (
        <ul className="sheet divide-y divide-rule">
          {[...active, ...closed].map((b) => {
            const Icon = categoryOf(b.category).icon;
            return (
              <li key={b.id}>
                <button
                  type="button"
                  disabled={!b.canEdit}
                  onClick={() => setEditing({ bill: b })}
                  className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors enabled:hover:bg-sunk/60 disabled:cursor-default sm:px-5"
                >
                  <Icon className="size-5 shrink-0 text-shared-text" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-[15px] font-[580]">
                      {b.name} {isClosed(b) && <Badge>encerrada</Badge>}
                    </span>
                    <span className="block text-[13px] text-muted">
                      Vence dia {b.dueDay} · desde {formatMonth(b.startMonth)}
                      {b.endMonth && ` até ${formatMonth(b.endMonth)}`}
                      {!b.canEdit && " · só quem cadastrou muda"}
                    </span>
                  </span>
                  <span className="num shrink-0 text-[16px] font-[620]">{formatBRL(b.amountCents)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {editing && (
        <FixedBillSheet
          bill={editing.bill}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void reload();
          }}
        />
      )}
    </div>
  );
}

function FixedBillSheet({ bill, onClose, onSaved }: { bill?: FixedBill | undefined; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(bill?.name ?? "");
  const [category, setCategory] = useState<ExpenseCategory>((bill?.category as ExpenseCategory | undefined) ?? "RENT");
  const [amountCents, setAmount] = useState(bill?.amountCents ?? 0);
  const [dueDay, setDueDay] = useState(String(bill?.dueDay ?? 5));
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [saving, setSaving] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const ended = Boolean(bill && (bill.endMonth || !bill.active));
  const [endMonth, setEndMonth] = useState(bill?.endMonth ?? thisMonth());

  /** "Encerrar depois de" a month, or open it again (null). */
  async function close(next: string | null) {
    if (!bill) return;
    setSaving(true);
    setErrors({});
    try {
      await api(`/shared/fixed-bills/${bill.id}`, { method: "PATCH", body: { endMonth: next } });
      toast.success(next ? `${bill.name}: última vez em ${formatMonth(next)}.` : `${bill.name} reaberta.`);
      onSaved();
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fields).length > 0) setErrors(error.fields);
      else toast.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const body = { name: name.trim(), category, amountCents, dueDay: Number(dueDay) };
      await api(bill ? `/shared/fixed-bills/${bill.id}` : "/shared/fixed-bills", { method: bill ? "PATCH" : "POST", body });
      toast.success(bill ? "Conta fixa atualizada (vale daqui pra frente)." : "Conta fixa cadastrada.");
      onSaved();
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fields).length > 0) setErrors(error.fields);
      else toast.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!bill) return;
    try {
      await api(`/shared/fixed-bills/${bill.id}`, { method: "DELETE" });
      toast.success("Conta fixa removida.");
      onSaved();
    } catch (error) {
      toast.error((error as Error).message);
      setConfirmRemove(false);
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={bill ? "Editar conta fixa" : "Nova conta fixa"}
      footer={
        <>
          {bill && (
            <Button variant="danger-ghost" className="mr-auto" onClick={() => setConfirmRemove(true)}>
              Remover
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="fixed-bill-form" loading={saving} disabled={!name.trim() || amountCents <= 0}>
            Salvar
          </Button>
        </>
      }
    >
      <form id="fixed-bill-form" onSubmit={save} className="flex flex-col gap-4">
        <Field label="Nome" error={errors.name}>
          {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Ex.: Aluguel" />}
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
          <Field label="Valor por mês" error={errors.amountCents} hint={bill ? "Vale para os meses ainda não pagos. Só um mês diferente? Mude o valor no “Eu paguei”." : undefined}>
            {(p) => <MoneyInput {...p} value={amountCents} onChange={setAmount} />}
          </Field>
          <Field label="Dia do vencimento" error={errors.dueDay}>
            {(p) => <Input {...p} type="number" inputMode="numeric" min={1} max={31} value={dueDay} onChange={(e) => setDueDay(e.target.value)} />}
          </Field>
        </div>
      </form>
      {bill && (
        <section aria-labelledby="close-bill" className="mt-5 flex flex-col gap-2 border-t border-rule pt-4">
          <h3 id="close-bill" className="text-[13px] font-[600]">
            {ended ? "Conta encerrada" : "Encerrar a conta"}
          </h3>
          {ended ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="min-w-0 flex-1 text-[13.5px] text-muted">
                {bill.endMonth ? `Aparece até ${formatMonth(bill.endMonth)}. Os meses antes disso que não foram pagos continuam “a pagar”.` : "Não aparece mais como “a pagar”."}
              </p>
              <Button variant="secondary" size="sm" loading={saving} onClick={() => close(null)}>
                Reabrir
              </Button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-end gap-3">
                <Field
                  label="Último mês"
                  error={errors.endMonth}
                  hint="Mudou de casa, cancelou a internet? Escolha o último mês dela. Os meses antes que ainda não foram pagos continuam “a pagar”."
                  className="min-w-40 flex-1"
                >
                  {(p) => <Input {...p} type="month" min={bill.startMonth} value={endMonth} onChange={(e) => setEndMonth(e.target.value)} />}
                </Field>
                <Button variant="secondary" loading={saving} disabled={!endMonth} onClick={() => close(endMonth)} className="mb-px">
                  Encerrar
                </Button>
              </div>
            </>
          )}
        </section>
      )}
      <ConfirmDialog
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        onConfirm={remove}
        confirmLabel="Remover"
        title="Remover esta conta fixa?"
        description="Se ela nunca foi paga, sai da lista. Se já foi paga, fica encerrada depois do último mês pago, e os meses pagos continuam nas despesas. Dá para desfazer no Histórico."
      />
    </Dialog>
  );
}
