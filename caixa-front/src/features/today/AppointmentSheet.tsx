import { ChevronDown, Gift, Minus, Plus, Split, Trash2, X } from "lucide-react";
import { type FormEvent, useId, useMemo, useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { HelpTip } from "@/components/ui/Help";
import { Skeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { serviceIcon } from "@/features/services/service-icons";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatBRL } from "@/lib/money";
import { PAYMENT_METHODS, paymentLabel } from "@/lib/payments";
import { useApi } from "@/lib/use-api";
import { PepperIcon } from "@/features/pimenta/PepperIcon";
import type { Appointment, AppointmentRequest, ClientList, PaymentMethod, ServiceItem, ServiceList, TopServices } from "@/types/api";

/** One line per service picked; tapping the same service again adds another line. */
/** serviceId is null only in theory: a service already used is deactivated, never deleted (ServiceService.remove). */
type Line = { key: number; serviceId: string | null; name: string; icon: string | null; priceCents: number };
let lineKey = 0;
const STAMP = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const stamp = (iso: string) => STAMP.format(new Date(iso)).replace(",", " às");
const dayMonth = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
const newLine = (service: ServiceItem): Line => ({ key: ++lineKey, serviceId: service.id, name: service.name, icon: service.icon, priceCents: service.priceCents });

/**
 * "Lançar atendimento" (and edit). Built for a hurry: tap the service, tap
 * the payment, tap Salvar — three taps for a simple cut. Each line's price
 * starts at the list price and can be changed (a discount). Client, time and
 * note are optional. The total shown is only a preview: the API computes it.
 *
 * The loose ends: "Cortesia" (a free cut, no payment), "Dividir" (part in
 * one method, part in another), "Fiado" (paid only part, or nothing: the
 * rest goes to the Livro da Pimenta, and then the client's name is needed),
 * "parece repetido" (the API answers 409 DUPLICATE and the barber confirms),
 * and an edit that moves the appointment to another day says so.
 */
export function AppointmentSheet({
  appointment,
  date,
  today,
  onClose,
  onSaved,
}: {
  appointment?: Appointment | undefined;
  date: string;
  today: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const editing = Boolean(appointment);
  const services = useApi<ServiceList>("/services");
  const top = useApi<TopServices>("/appointments/top-services");
  const clients = useApi<ClientList>("/clients");
  const listId = useId();

  const [lines, setLines] = useState<Line[]>(() =>
    appointment ? appointment.items.map((i) => ({ key: ++lineKey, serviceId: i.serviceId, name: i.name, icon: null, priceCents: i.priceCents })) : [],
  );
  const [payment, setPayment] = useState<PaymentMethod | null>(appointment?.paymentMethod ?? null);
  const [courtesy, setCourtesy] = useState(appointment?.courtesy ?? false);
  const [split, setSplit] = useState<{ method: PaymentMethod | null; amountCents: number } | null>(appointment?.split ?? null);
  // Fiado: what the client paid now; the rest of the total goes to the Livro da Pimenta. null = paid in full.
  const [paidNow, setPaidNow] = useState<number | null>(appointment && appointment.owedCents > 0 ? appointment.paidCents : null);
  const [duplicate, setDuplicate] = useState<string | null>(null);
  const [clientName, setClientName] = useState(appointment?.client?.name ?? "");
  const [note, setNote] = useState(appointment?.note ?? "");
  const [when, setWhen] = useState({ date: appointment?.date ?? date, time: appointment?.time ?? "" });
  const [more, setMore] = useState(Boolean(appointment?.note) || date !== today);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Active services, the barber's most used first (then the shop's order).
  const grid = useMemo(() => {
    const uses = new Map((top.data ?? []).map((t) => [t.serviceId, t.count]));
    return (services.data ?? []).filter((s) => s.active).sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0) || a.position - b.position);
  }, [services.data, top.data]);

  const count = (serviceId: string | null) => lines.filter((l) => l.serviceId === serviceId).length;
  const total = courtesy ? 0 : lines.reduce((sum, l) => sum + l.priceCents, 0);
  const fiado = paidNow !== null && !courtesy;
  const paid = fiado ? Math.min(paidNow, total) : total;
  const owed = total - paid;
  const needsClient = owed > 0 && !clientName.trim();
  const splitOk = !split || paid === 0 || (split.method !== null && split.method !== payment && split.amountCents > 0 && split.amountCents < paid);
  const ready = lines.length > 0 && (courtesy || (lines.every((l) => l.priceCents > 0) && (paid === 0 || payment) && splitOk && !needsClient));

  function add(service: ServiceItem) {
    if (lines.length >= 10) return toast.error("No máximo 10 serviços por atendimento.");
    setLines((current) => [...current, newLine(service)]);
  }

  async function save(event?: FormEvent, allowDuplicate = false) {
    event?.preventDefault();
    if (!ready) {
      setErrors({
        items: lines.length === 0 ? "Escolha pelo menos um serviço." : undefined,
        paymentMethod: payment || courtesy || paid === 0 ? undefined : "Escolha a forma de pagamento.",
        clientName: needsClient ? "Quem ficou devendo? Escreva o nome." : undefined,
      });
      return;
    }
    setSaving(true);
    setErrors({});
    const body: AppointmentRequest = {
      // A null serviceId (see Line) is sent as is; the API answers "Serviço inválido".
      items: lines.map((l) => ({ serviceId: l.serviceId as string, priceCents: l.priceCents })),
      paymentMethod: courtesy || paid === 0 ? null : payment,
      courtesy,
      owedCents: courtesy ? 0 : owed,
      split: !courtesy && paid > 0 && split?.method ? { method: split.method, amountCents: split.amountCents } : null,
      allowDuplicate,
      clientName: clientName.trim() || null,
      note: note.trim() || null,
    };
    if (more || editing) {
      body.date = when.date;
      if (when.time) body.time = when.time;
    }
    try {
      const saved = await api<Appointment>(appointment ? `/appointments/${appointment.id}` : "/appointments", { method: editing ? "PUT" : "POST", body });
      const movedTo = saved.data.date !== date ? saved.data.date : null;
      if (movedTo) toast.success(`${editing ? "Atendimento movido" : "Lançado"} para o dia ${dayMonth(movedTo)}.`);
      else if (editing) toast.success("Atendimento atualizado.");
      else if (courtesy) toast.success("Cortesia lançada.");
      else toast.success(owed > 0 ? `Lançado: ${formatBRL(total)} · ${formatBRL(owed)} na pimenta.` : `Lançado: ${formatBRL(total)}.`);
      onSaved();
    } catch (caught) {
      // api() throws ApiError (fields always set) or, rarely, another Error (no fields).
      const error = caught as Error & Partial<Pick<ApiError, "fields" | "code">>;
      if (error.code === "DUPLICATE") {
        setDuplicate(error.message);
        return;
      }
      setErrors(error.fields ?? {});
      if (!error.fields || Object.keys(error.fields).length === 0) toast.error(error.message);
      else if (error.fields.items) toast.error(error.fields.items);
      else if (error.fields.split) toast.error(error.fields.split);
      else if (error.fields.owedCents) toast.error(error.fields.owedCents);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!appointment) return; // only offered while editing
    setSaving(true);
    try {
      await api(`/appointments/${appointment.id}`, { method: "DELETE" });
      toast.success("Atendimento excluído.");
      onSaved();
    } catch (error) {
      toast.error((error as Error).message);
      setSaving(false);
      setConfirmDelete(false);
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      focusField={false}
      title={editing ? "Editar atendimento" : "Lançar atendimento"}
      footer={
        <div className="flex w-full flex-col gap-3">
          {/* Payment sits by Salvar: service on top, payment and Salvar here — three taps, no scrolling. */}
          <fieldset>
            <legend className="sr-only">Pagamento</legend>
            {errors.paymentMethod && <p className="mb-1.5 text-[13px] text-negative">{errors.paymentMethod}</p>}
            <div className={cn("grid grid-cols-4 gap-1.5", (courtesy || (fiado && paid === 0)) && "opacity-45")}>
              {PAYMENT_METHODS.map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setCourtesy(false);
                    setPayment(key);
                    if (split?.method === key) setSplit({ ...split, method: null });
                    // Picking how they paid while "não pagou nada" is set: they paid something after all.
                    if (fiado && paid === 0) setPaidNow(null);
                  }}
                  aria-pressed={!courtesy && payment === key}
                  className={cn(
                    "flex min-h-12 items-center justify-center gap-1.5 rounded-sm border text-[13.5px] font-[600] transition-[background-color,border-color,transform] duration-150 active:scale-[0.97]",
                    !courtesy && payment === key ? "border-ink bg-ink text-bg" : "border-field bg-paper hover:bg-sunk",
                  )}
                >
                  <Icon className="hidden size-4 sm:block" aria-hidden />
                  {label}
                </button>
              ))}
            </div>
            {/* Second part of a split payment: the rest stays in the method above. */}
            {/* Fiado: what was paid now; the rest goes to the Livro da Pimenta. */}
            {fiado && (
              <div className="mt-2 flex flex-col gap-1.5 rounded-sm border border-rule p-2">
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1.5 text-[13px] font-[600]">
                    <PepperIcon className="size-4 text-accent" aria-hidden /> Pagou agora
                  </span>
                  <div className="ml-auto flex gap-1" role="group" aria-label="Atalhos do valor pago">
                    {[
                      { label: "Nada", cents: 0 },
                      { label: "Metade", cents: Math.round(total / 2) },
                    ].map((q) => (
                      <button
                        key={q.label}
                        type="button"
                        onClick={() => setPaidNow(q.cents)}
                        aria-pressed={paidNow === q.cents && total > 0}
                        className={cn("min-h-10 rounded-sm border px-2.5 text-[12.5px] font-[600]", paidNow === q.cents && total > 0 ? "border-ink bg-ink text-bg" : "border-field bg-paper hover:bg-sunk")}
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <MoneyInput aria-label="Quanto pagou agora" value={paidNow ?? 0} onChange={(cents) => setPaidNow(cents)} className="w-32 shrink-0" />
                  <span className="min-w-0 flex-1 text-[12.5px] leading-snug text-muted">
                    {total === 0 ? (
                      "Escolha o serviço acima."
                    ) : (paidNow ?? 0) >= total ? (
                      "Pagou tudo: nada fica na pimenta."
                    ) : (
                      <>
                        Fica na pimenta: <strong className="num font-[650] text-neg">{formatBRL(owed, { reveal: true })}</strong>
                        {needsClient && <span className="block">Escreva o nome do cliente abaixo.</span>}
                      </>
                    )}
                  </span>
                </div>
              </div>
            )}
            {split && !courtesy && paid > 0 && (
              <div className="mt-2 flex flex-col gap-1.5 rounded-sm border border-rule p-2">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-[600]">Outra parte</span>
                  <div className="ml-auto flex gap-1" role="group" aria-label="Forma da outra parte">
                    {PAYMENT_METHODS.filter((m) => m.key !== payment).map((m) => (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => setSplit({ ...split, method: m.key })}
                        aria-pressed={split.method === m.key}
                        className={cn(
                          "min-h-10 rounded-sm border px-2.5 text-[12.5px] font-[600]",
                          split.method === m.key ? "border-ink bg-ink text-bg" : "border-field bg-paper hover:bg-sunk",
                        )}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <MoneyInput aria-label="Valor da outra parte" value={split.amountCents} onChange={(cents) => setSplit({ ...split, amountCents: cents })} className="w-32 shrink-0" />
                  <span className="min-w-0 flex-1 text-[12.5px] leading-snug text-muted">
                    {!payment
                      ? "Escolha a forma principal acima."
                      : split.amountCents >= paid && paid > 0
                        ? fiado
                          ? "Tem que ser menor que o valor pago."
                          : "Tem que ser menor que o total."
                        : `${paymentLabel(payment)} ${formatBRL(Math.max(paid - split.amountCents, 0), { reveal: true })}${split.method ? ` + ${paymentLabel(split.method)} ${formatBRL(split.amountCents, { reveal: true })}` : ""}`}
                  </span>
                </div>
              </div>
            )}
            <div className="mt-1.5 flex flex-wrap gap-x-1">
              <button
                type="button"
                onClick={() => {
                  setCourtesy(false);
                  setSplit(split ? null : { method: null, amountCents: 0 });
                }}
                aria-pressed={Boolean(split) && !courtesy}
                className={cn("flex min-h-10 items-center gap-1.5 rounded-sm px-2 text-[13px] font-[560]", split && !courtesy ? "text-ink" : "text-muted hover:text-ink")}
              >
                <Split className="size-4" aria-hidden /> {split && !courtesy ? "Não dividir" : "Dividir"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCourtesy(false);
                  setPaidNow(fiado ? null : 0);
                }}
                aria-pressed={fiado}
                className={cn("flex min-h-10 items-center gap-1.5 rounded-sm px-2 text-[13px] font-[560]", fiado ? "text-ink" : "text-muted hover:text-ink")}
              >
                <PepperIcon className={cn("size-4", fiado && "text-accent")} aria-hidden /> {fiado ? "Pagou tudo" : "Fiado"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCourtesy(!courtesy);
                  setPaidNow(null);
                }}
                aria-pressed={courtesy}
                className={cn("flex min-h-10 items-center gap-1.5 rounded-sm px-2 text-[13px] font-[560]", courtesy ? "text-ink" : "text-muted hover:text-ink")}
              >
                <Gift className="size-4" aria-hidden /> {courtesy ? "Cortesia (tocar para tirar)" : "Cortesia"}
              </button>
            </div>
          </fieldset>
          <div className="flex items-center gap-3">
            {editing && (
              <Button variant="danger-ghost" size="icon" onClick={() => setConfirmDelete(true)} aria-label="Excluir atendimento" disabled={saving}>
                <Trash2 className="size-5" aria-hidden />
              </Button>
            )}
            <div className="mr-auto min-w-0">
              <span className="block text-[12px] text-muted">{owed > 0 ? <>Total · <span className="text-neg">{formatBRL(owed, { reveal: true })} fiado</span></> : "Total"}</span>
              <span className="display num block text-[28px] leading-none">{courtesy ? "Cortesia" : formatBRL(total, { reveal: true })}</span>
            </div>
            <Button type="submit" form="appointment-form" size="lg" loading={saving} disabled={!ready} className="min-w-36 justify-center">
              Salvar
            </Button>
          </div>
        </div>
      }
    >
      <form id="appointment-form" onSubmit={save} noValidate className="flex flex-col gap-5">
        {appointment && (
          <p className="-mb-2 flex items-center gap-0.5 text-[12.5px] text-muted">
            Lançado em {stamp(appointment.createdAt)}
            {appointment.edited && ` · editado em ${stamp(appointment.updatedAt)}`}
            <HelpTip about="editar">Errou? Mude aqui e salve. O Histórico guarda como era, e dá para desfazer.</HelpTip>
          </p>
        )}
        {/* 1. What was done */}
        <section aria-labelledby="services-label" className="flex flex-col gap-2">
          <h3 id="services-label" className="text-[13px] font-[600]">
            Serviço {errors.items && <span className="font-normal text-negative">· {errors.items}</span>}
          </h3>
          {services.loading && !services.data ? (
            <Skeleton className="h-40" />
          ) : grid.length === 0 ? (
            <p className="rounded-sm bg-sunk px-3 py-3 text-[14px] text-ink-2">
              A barbearia ainda não tem serviços.{" "}
              <Link to="/configuracoes/servicos" className="font-[600] text-accent-text underline">
                Cadastrar serviços
              </Link>
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {grid.map((s) => {
                const Icon = serviceIcon(s.icon);
                const n = count(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => add(s)}
                    aria-label={`${s.name}, ${formatBRL(s.priceCents, { reveal: true })}${n ? `, ${n} no atendimento` : ""}`}
                    className={cn(
                      "relative flex min-h-[72px] flex-col items-start justify-between gap-1 rounded-sm border p-2.5 text-left transition-[background-color,border-color,transform] duration-150 active:scale-[0.97]",
                      n ? "border-accent bg-accent-soft" : "border-rule bg-paper hover:border-field",
                    )}
                  >
                    <span className="flex w-full items-start gap-1.5">
                      <Icon className={cn("mt-0.5 size-4 shrink-0", n ? "text-accent-text" : "text-muted")} aria-hidden />
                      <span className="line-clamp-2 text-[13.5px] leading-tight font-[580]">{s.name}</span>
                    </span>
                    <span className="num text-[13px] text-muted">{formatBRL(s.priceCents, { reveal: true })}</span>
                    {n > 0 && (
                      <span className="absolute -top-2 -right-1.5 grid size-6 place-items-center rounded-full bg-accent text-[12px] font-[700] text-accent-ink animate-[stamp_260ms_ease-out]" aria-hidden>
                        {n}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* The lines, with the price charged (editable) */}
        {lines.length > 0 && (
          <ul className="flex flex-col divide-y divide-rule rounded-sm border border-rule">
            {lines.map((line) => (
              <li key={line.key} className="flex items-center gap-2 px-3 py-2">
                <span className="min-w-0 flex-1 truncate text-[14px] font-[560]">{line.name}</span>
                <MoneyInput
                  aria-label={`Preço de ${line.name}`}
                  disabled={courtesy}
                  value={courtesy ? 0 : line.priceCents}
                  onChange={(cents) => setLines((current) => current.map((l) => (l.key === line.key ? { ...l, priceCents: cents } : l)))}
                  className="w-32 shrink-0"
                />
                <button
                  type="button"
                  onClick={() => setLines((current) => current.filter((l) => l.key !== line.key))}
                  aria-label={`Tirar ${line.name}`}
                  className="grid size-10 shrink-0 place-items-center rounded-sm text-faint hover:bg-sunk hover:text-ink"
                >
                  {count(line.serviceId) > 1 ? <Minus className="size-4" aria-hidden /> : <X className="size-4" aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
        )}

        {/* Optional */}
        <Field label="Cliente" optional={owed === 0} error={errors.clientName}>
          {(a11y) => (
            <>
              <Input {...a11y} value={clientName} onChange={(e) => setClientName(e.target.value)} list={listId} maxLength={60} autoComplete="off" placeholder={owed > 0 ? "Quem ficou devendo" : "Nome, se quiser"} />
              <datalist id={listId}>
                {(clients.data ?? []).map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
            </>
          )}
        </Field>

        {!more ? (
          <button type="button" onClick={() => setMore(true)} className="flex min-h-11 items-center gap-1.5 self-start rounded-sm text-[14px] font-[560] text-muted hover:text-ink">
            <Plus className="size-4" aria-hidden /> Hora, data ou observação
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Data" error={errors.date}>
              {(a11y) => <Input {...a11y} type="date" max={today} value={when.date} onChange={(e) => setWhen((w) => ({ ...w, date: e.target.value }))} />}
            </Field>
            <Field label="Hora" optional={!editing} error={errors.time} hint={editing ? undefined : "Vazio: agora"}>
              {(a11y) => <Input {...a11y} type="time" value={when.time} onChange={(e) => setWhen((w) => ({ ...w, time: e.target.value }))} />}
            </Field>
            <Field label="Observação" optional error={errors.note} className="col-span-2">
              {(a11y) => <Textarea {...a11y} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} rows={2} />}
            </Field>
            {!editing && (
              <button type="button" onClick={() => setMore(false)} className="col-span-2 flex min-h-11 items-center gap-1.5 justify-self-start text-[13px] text-muted hover:text-ink">
                <ChevronDown className="size-4 rotate-180" aria-hidden /> Esconder
              </button>
            )}
          </div>
        )}
      </form>
      <ConfirmDialog
        open={Boolean(duplicate)}
        onClose={() => setDuplicate(null)}
        onConfirm={() => {
          setDuplicate(null);
          void save(undefined, true);
        }}
        confirmVariant="primary"
        confirmLabel="Lançar mesmo assim"
        title="Parece repetido"
        description={`${duplicate ?? ""} Se foi outro cliente, lance de novo. Se não, cancele: o primeiro já está no seu caixa.`}
      />
      {editing && (
        <ConfirmDialog
          open={confirmDelete}
          onClose={() => setConfirmDelete(false)}
          onConfirm={remove}
          loading={saving}
          title="Excluir este atendimento?"
          description="Ele sai do seu caixa. Dá para desfazer pelo aviso ou em Configurações → Histórico."
        />
      )}
    </Dialog>
  );
}
