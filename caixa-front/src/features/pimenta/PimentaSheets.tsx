import { HandCoins, Plus, Scissors, Trash2, UserRound } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { api, type ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatBRL } from "@/lib/money";
import { PAYMENT_METHODS, paymentLabel } from "@/lib/payments";
import { useApi } from "@/lib/use-api";
import type { ClientList, PaymentMethod, TabClientPage, TabEntryRequest, TabMove, TabPaymentRequest } from "@/types/api";
import { PepperIcon } from "./PepperIcon";

const dayMonth = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
type FieldErrors = Record<string, string | undefined>;
/** api() throws ApiError (fields always set) or, rarely, another Error (no fields). */
const asApiError = (caught: unknown) => caught as Error & Partial<Pick<ApiError, "fields" | "code">>;

/**
 * One client's page in the Livro da Pimenta: what they owe now, "Recebi" and
 * "Anotar mais", and every fiado and payment, newest first. A fiado from an
 * appointment is fixed on its day in Hoje; an entry or a payment can be
 * deleted here (Histórico keeps it, Desfazer brings it back).
 */
export function ClientSheet({ clientId, onClose, onChanged }: { clientId: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const page = useApi<TabClientPage>(`/pimenta/clients/${clientId}`);
  const [sheet, setSheet] = useState<"receive" | "entry" | null>(null);
  const [removing, setRemoving] = useState<TabMove | null>(null);
  const [busy, setBusy] = useState(false);
  const data = page.data;

  const changed = () => {
    setSheet(null);
    void page.reload();
    onChanged();
  };

  async function remove() {
    if (!removing) return;
    setBusy(true);
    try {
      await api(`/pimenta/${removing.kind === "payment" ? "payments" : "entries"}/${removing.id}`, { method: "DELETE" });
      toast.success(removing.kind === "payment" ? "Pagamento apagado." : "Fiado apagado.");
      setRemoving(null);
      changed();
    } catch (caught) {
      toast.error(asApiError(caught).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      focusField={false}
      title={
        <span className="flex items-center gap-2">
          <UserRound className="size-5 text-muted" aria-hidden /> {data?.client.name ?? "Cliente"}
        </span>
      }
      footer={
        data && (
          <div className="flex w-full gap-2">
            <Button variant="secondary" onClick={() => setSheet("entry")} className="flex-1 justify-center">
              <Plus className="size-4" aria-hidden /> Anotar mais
            </Button>
            <Button onClick={() => setSheet("receive")} disabled={data.balanceCents <= 0} className="flex-1 justify-center">
              <HandCoins className="size-4" aria-hidden /> Recebi
            </Button>
          </div>
        )
      }
    >
      {page.error ? (
        <ErrorState error={page.error} onRetry={page.reload} />
      ) : !data ? (
        <Skeleton className="h-48" />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex items-end justify-between gap-3 rounded-sm bg-sunk px-4 py-3">
            <div>
              <span className="label block">{data.balanceCents > 0 ? "Deve a você" : "Não deve nada"}</span>
              <span className={cn("display num block text-[36px] leading-none", data.balanceCents > 0 && "text-neg")}>{formatBRL(data.balanceCents)}</span>
            </div>
            {data.paidCents > 0 && (
              <span className="pb-1 text-right text-[12.5px] leading-snug text-muted">
                Anotado {formatBRL(data.chargedCents)}
                <br />
                Já pagou {formatBRL(data.paidCents)}
              </span>
            )}
          </div>

          {data.moves.length === 0 ? (
            <p className="text-[14px] text-muted">Nada anotado para este cliente.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-rule rounded-sm border border-rule">
              {data.moves.map((m) => (
                <li key={`${m.kind}:${m.id}`} className="flex min-h-14 items-center gap-3 px-3 py-2">
                  <span className="num w-11 shrink-0 text-[13px] font-[600] text-muted">{dayMonth(m.date)}</span>
                  <span className="hidden size-8 shrink-0 place-items-center rounded-full bg-sunk text-muted sm:grid" aria-hidden>
                    {m.kind === "payment" ? <HandCoins className="size-4" /> : m.kind === "appointment" ? <Scissors className="size-4" /> : <PepperIcon className="size-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-[560]">{m.kind === "payment" ? "Pagou" : m.description}</span>
                    <span className="block truncate text-[12.5px] text-muted">
                      {m.kind === "appointment" ? (
                        <Link to={`/hoje?dia=${m.date}`} className="underline-offset-2 hover:underline">
                          {m.time ? `${m.time} · ` : ""}total {formatBRL(m.totalCents ?? 0)}
                        </Link>
                      ) : m.kind === "payment" ? (
                        `${paymentLabel(m.method ?? "")}${m.time ? ` · ${m.time}` : ""}${m.note ? ` · ${m.note}` : ""}`
                      ) : (
                        "Anotado no livro"
                      )}
                    </span>
                  </span>
                  <span className={cn("num shrink-0 text-[15px] font-[620]", m.kind === "payment" ? "text-pos" : "text-neg")}>
                    {m.kind === "payment" ? "−" : "+"}
                    {formatBRL(m.amountCents)}
                  </span>
                  {m.kind !== "appointment" ? (
                    <Button variant="ghost" size="icon-sm" onClick={() => setRemoving(m)} aria-label={m.kind === "payment" ? "Apagar pagamento" : "Apagar fiado"}>
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  ) : (
                    <span className="w-10 shrink-0" aria-hidden />
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {sheet === "receive" && data && <ReceiveSheet client={data.client} balanceCents={data.balanceCents} onClose={() => setSheet(null)} onSaved={changed} />}
      {sheet === "entry" && data && <EntrySheet clientName={data.client.name} onClose={() => setSheet(null)} onSaved={changed} />}
      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        onConfirm={remove}
        loading={busy}
        title={removing?.kind === "payment" ? "Apagar este pagamento?" : "Apagar este fiado?"}
        description={removing?.kind === "payment" ? "O valor volta a ficar devendo e sai do caixa do dia em que foi recebido. Dá para desfazer no Histórico." : "O cliente deixa de dever esse valor. Dá para desfazer no Histórico."}
        confirmLabel="Apagar"
      />
    </Dialog>
  );
}

/**
 * "Recebi": the client paid (part of) what they owe. The money enters the
 * barber's closing today, in the method chosen. Never more than they owe.
 */
export function ReceiveSheet({ client, balanceCents, onClose, onSaved }: { client: { id: string; name: string }; balanceCents: number; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [amount, setAmount] = useState(balanceCents);
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const ready = amount > 0 && amount <= balanceCents && method !== null;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!ready || !method) {
      setErrors({ method: method ? undefined : "Escolha como ele pagou.", amountCents: amount > balanceCents ? `Ele deve ${formatBRL(balanceCents, { reveal: true })}.` : undefined });
      return;
    }
    setSaving(true);
    const body: TabPaymentRequest = { clientId: client.id, amountCents: amount, method };
    try {
      await api("/pimenta/payments", { method: "POST", body });
      toast.success(amount === balanceCents ? `${client.name} quitou: ${formatBRL(amount)} no caixa de hoje.` : `Recebido: ${formatBRL(amount)} no caixa de hoje.`);
      onSaved();
    } catch (caught) {
      const error = asApiError(caught);
      setErrors(error.fields ?? {});
      if (!error.fields || Object.keys(error.fields).length === 0) toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={`Recebi de ${client.name}`}
      description={`Ele deve ${formatBRL(balanceCents, { reveal: true })}. O valor entra no seu caixa de hoje.`}
      footer={
        <Button type="submit" form="receive-form" size="lg" loading={saving} disabled={!ready} className="w-full justify-center">
          Salvar
        </Button>
      }
    >
      <form id="receive-form" onSubmit={save} noValidate className="flex flex-col gap-4">
        <Field label="Quanto pagou" error={errors.amountCents}>
          {(a11y) => (
            <div className="flex items-center gap-2">
              <MoneyInput {...a11y} value={amount} onChange={setAmount} className="w-40" />
              {[
                { label: "Tudo", cents: balanceCents },
                { label: "Metade", cents: Math.round(balanceCents / 2) },
              ].map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => setAmount(q.cents)}
                  aria-pressed={amount === q.cents}
                  className={cn("min-h-12 rounded-sm border px-3 text-[13px] font-[600]", amount === q.cents ? "border-ink bg-ink text-bg" : "border-field bg-paper hover:bg-sunk")}
                >
                  {q.label}
                </button>
              ))}
            </div>
          )}
        </Field>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-[13px] font-[560]">Como pagou</legend>
          {errors.method && <p className="text-[13px] text-negative">{errors.method}</p>}
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {PAYMENT_METHODS.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => setMethod(key)}
                aria-pressed={method === key}
                className={cn(
                  "flex min-h-12 items-center justify-center gap-1.5 rounded-sm border text-[13.5px] font-[600] transition-colors",
                  method === key ? "border-ink bg-ink text-bg" : "border-field bg-paper hover:bg-sunk",
                )}
              >
                <Icon className="size-4" aria-hidden /> {label}
              </button>
            ))}
          </div>
        </fieldset>
        {amount > 0 && amount < balanceCents && (
          <p className="text-[13px] text-muted">
            Continua devendo <strong className="num text-neg">{formatBRL(balanceCents - amount, { reveal: true })}</strong>.
          </p>
        )}
      </form>
    </Dialog>
  );
}

/**
 * "Anotar fiado": a debt written straight in the book (an old fiado, a
 * product, money lent), not from an appointment. A new name creates the client.
 */
export function EntrySheet({ clientName: initialName = "", onClose, onSaved }: { clientName?: string; onClose: () => void; onSaved: (clientId: string) => void }) {
  const toast = useToast();
  const clients = useApi<ClientList>(initialName ? null : "/clients");
  const listId = useId();
  const [name, setName] = useState(initialName);
  const [amount, setAmount] = useState(0);
  const [note, setNote] = useState("");
  const [date, setDate] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const ready = name.trim().length > 0 && amount > 0;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!ready) {
      setErrors({ clientName: name.trim() ? undefined : "Quem está devendo?", amountCents: amount > 0 ? undefined : "Quanto ele deve?" });
      return;
    }
    setSaving(true);
    const body: TabEntryRequest = { clientName: name.trim(), amountCents: amount, note: note.trim() || null };
    if (date) body.date = date;
    try {
      const saved = await api<TabClientPage>("/pimenta/entries", { method: "POST", body });
      toast.success(`Anotado: ${saved.data.client.name} deve ${formatBRL(saved.data.balanceCents)}.`);
      onSaved(saved.data.client.id);
    } catch (caught) {
      const error = asApiError(caught);
      setErrors(error.fields ?? {});
      if (!error.fields || Object.keys(error.fields).length === 0) toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={initialName ? `Anotar para ${initialName}` : "Anotar fiado"}
      description="Para o que não veio de um atendimento: fiado antigo, um produto, dinheiro emprestado."
      footer={
        <Button type="submit" form="entry-form" size="lg" loading={saving} disabled={!ready} className="w-full justify-center">
          Anotar
        </Button>
      }
    >
      <form id="entry-form" onSubmit={save} noValidate className="flex flex-col gap-4">
        {!initialName && (
          <Field label="Cliente" error={errors.clientName}>
            {(a11y) => (
              <>
                <Input {...a11y} value={name} onChange={(e) => setName(e.target.value)} list={listId} maxLength={60} autoComplete="off" placeholder="Quem está devendo" />
                <datalist id={listId}>
                  {(clients.data ?? []).map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
        )}
        <Field label="Quanto deve" error={errors.amountCents}>
          {(a11y) => <MoneyInput {...a11y} value={amount} onChange={setAmount} className="w-40" />}
        </Field>
        <Field label="O quê" optional error={errors.note}>
          {(a11y) => <Textarea {...a11y} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} rows={2} placeholder="Pomada, fiado do caderno antigo…" />}
        </Field>
        <Field label="Dia" optional error={errors.date} hint="Vazio: hoje. Para um fiado antigo, ponha o dia em que ficou devendo.">
          {(a11y) => <Input {...a11y} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}
        </Field>
      </form>
    </Dialog>
  );
}
