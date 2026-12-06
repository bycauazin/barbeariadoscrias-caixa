import { ArrowRightLeft, CalendarClock, Check, ChevronLeft, ChevronRight, CircleSlash, Handshake, Megaphone, Plus, Receipt } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { PageHeader } from "@/components/ui/Layout";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { NoShop } from "@/features/shop/NoShop";
import { cn } from "@/lib/cn";
import { categoryOf, dayMonth, formatMonth, shiftMonth } from "@/lib/expenses";
import { formatBRL } from "@/lib/money";
import { paymentLabel } from "@/lib/payments";
import { useApi } from "@/lib/use-api";
import type { HistoryList, MonthBill, SharedExpense, SharedOverview, Settlement } from "@/types/api";
import { ExpenseSheet, PayBillSheet, SettlementSheet } from "./BillSheets";

type Sheet = { kind: "expense"; expense?: SharedExpense } | { kind: "pay"; bill: MonthBill } | { kind: "settle" } | null;

/** Section title with the shared marker (blue = what the partners share). */
function SectionTitle({ children, action }: { children: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-2">
      <h2 className="label flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-shared" aria-hidden />
        {children}
      </h2>
      {action}
    </div>
  );
}

/**
 * Contas da barbearia (shared, like Splitwise): the balance between the
 * partners on top, the month's fixed bills ("a pagar" / pago por quem), the
 * expenses, the settlements and the mural. Everyone sees all of it; only who
 * launched something changes it. Nobody's own caixa appears here.
 */
export function BillsPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const requested = params.get("mes") ?? undefined;
  const { data, error, reload } = useApi<SharedOverview>(user?.shop ? "/shared" : null, { month: requested });
  const mural = useApi<HistoryList>(user?.shop ? "/history?scope=bills" : null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [removing, setRemoving] = useState<Settlement | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  if (!user?.shop) return <NoShop />;

  const month = data?.month ?? requested;
  const thisMonth = data?.today.slice(0, 7);
  const go = (next: string) => setParams(next === thisMonth ? {} : { mes: next }, { replace: true });
  const done = () => {
    setSheet(null);
    void reload();
    void mural.reload();
  };
  const activePartners = data?.balance.partners.filter((p) => p.active).length ?? 1;

  /** Runs a quick change (desmarcar "não houve", apagar acerto) and reloads. */
  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      done();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  }

  /** The payment of a fixed bill is an expense: open it to fix the amount or delete it ("desfazer o pagamento"). */
  async function openPayment(expenseId: string) {
    const local = data?.expenses.find((e) => e.id === expenseId);
    if (local) return setSheet({ kind: "expense", expense: local });
    try {
      setSheet({ kind: "expense", expense: (await api<SharedExpense>(`/shared/expenses/${expenseId}`)).data });
    } catch (error) {
      toast.error((error as Error).message);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={<span className="text-shared-text">Compartilhado entre os sócios</span>}
        title="Contas da barbearia"
        description="Despesas da barbearia, divididas em partes iguais entre os sócios. Todos veem tudo; só quem lançou muda ou desfaz. O caixa de cada um continua só dele."
        actions={
          <Button onClick={() => setSheet({ kind: "expense" })} disabled={!data}>
            <Plus className="size-4" aria-hidden /> Lançar despesa
          </Button>
        }
      />

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? (
        <Skeleton className="h-96" />
      ) : (
        <>
          {/* Balance */}
          <section className="sheet flex flex-col gap-4 border-l-4 border-l-shared p-4 sm:p-5" aria-label="Saldo entre os sócios">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="label">Seu saldo com os sócios</p>
                {data.balance.myNetCents === 0 ? (
                  <p className="display text-[28px] text-pos sm:text-[34px]">Tudo acertado</p>
                ) : data.balance.myNetCents > 0 ? (
                  <p className="display num text-[28px] text-pos sm:text-[34px]">Te devem {formatBRL(data.balance.myNetCents)}</p>
                ) : (
                  <p className="display num text-[28px] text-neg sm:text-[34px]">Você deve {formatBRL(-data.balance.myNetCents)}</p>
                )}
              </div>
              {activePartners > 1 && (
                <Button variant="secondary" onClick={() => setSheet({ kind: "settle" })}>
                  <Handshake className="size-4" aria-hidden /> Registrar acerto
                </Button>
              )}
            </div>
            {data.balance.debts.length > 0 && (
              <ul className="flex flex-col gap-1.5">
                {data.balance.debts.map((d) => (
                  <li key={`${d.from.id}-${d.to.id}`} className="flex items-center gap-2 text-[14.5px]">
                    <ArrowRightLeft className="size-4 shrink-0 text-shared-text" aria-hidden />
                    <span>
                      {d.from.isMe ? "Você deve" : `${d.from.name} ${d.to.isMe ? "te deve" : "deve"}`}{" "}
                      <span className={cn("num font-[640]", d.from.isMe ? "text-neg" : d.to.isMe ? "text-pos" : "")}>{formatBRL(d.amountCents)}</span>
                      {!d.to.isMe && ` a ${d.to.name}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Month */}
          <div className="flex items-center justify-between gap-2">
            <h2 className="display text-[24px] first-letter:uppercase">{month ? formatMonth(month) : ""}</h2>
            <div className="flex items-center gap-1">
              {month !== thisMonth && thisMonth && (
                <Button variant="secondary" size="sm" onClick={() => go(thisMonth)}>
                  Este mês
                </Button>
              )}
              <Button variant="ghost" size="icon" aria-label="Mês anterior" onClick={() => month && go(shiftMonth(month, -1))}>
                <ChevronLeft className="size-5" aria-hidden />
              </Button>
              <Button variant="ghost" size="icon" aria-label="Próximo mês" disabled={month === thisMonth} onClick={() => month && go(shiftMonth(month, 1))}>
                <ChevronRight className="size-5" aria-hidden />
              </Button>
            </div>
          </div>

          {/* Fixed bills */}
          <section className="flex flex-col gap-2">
            <SectionTitle
              action={
                <Link to="/configuracoes/contas-fixas" className="text-[13.5px] font-[560] text-shared-text underline-offset-4 hover:underline">
                  Gerenciar contas fixas
                </Link>
              }
            >
              Contas fixas do mês
            </SectionTitle>
            {data.bills.length === 0 ? (
              <EmptyState icon={CalendarClock} title="Nenhuma conta fixa" description="Aluguel, internet, luz: cadastre uma vez e ela aparece todo mês como “a pagar”." />
            ) : (
              <ul className="sheet divide-y divide-rule">
                {data.bills.map((b) => {
                  const Icon = categoryOf(b.category).icon;
                  const late = b.status === "PENDING" && b.dueDate < data.today;
                  return (
                    <li key={b.id} className="flex min-h-16 flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                      <Icon className="size-5 shrink-0 text-shared-text" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-[580]">{b.name}</span>
                        <span className="block text-[13px] text-muted">
                          {b.payment ? (
                            <>
                              <Check className="inline size-3.5 text-pos" aria-hidden /> Pago por {b.payment.isMe ? "você" : b.payment.paidByName} em {dayMonth(b.payment.date)}
                            </>
                          ) : b.status === "SKIPPED" ? (
                            <>
                              <CircleSlash className="inline size-3.5" aria-hidden /> Não houve este mês{b.skip?.isMe ? " (você marcou)" : ""}
                            </>
                          ) : (
                            <span className={cn(late && "font-[600] text-neg")}>
                              {late ? "Vencida" : "A pagar"} · vence {dayMonth(b.dueDate)}
                            </span>
                          )}
                        </span>
                      </span>
                      <span className={cn("num shrink-0 text-[16px] font-[620]", b.status === "SKIPPED" && "text-faint line-through")}>{formatBRL(b.amountCents)}</span>
                      {b.status === "PENDING" && (
                        <Button variant="secondary" size="sm" onClick={() => setSheet({ kind: "pay", bill: b })}>
                          Eu paguei
                        </Button>
                      )}
                      {b.status === "SKIPPED" && b.skip?.canUndo && month && (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => run(() => api(`/shared/fixed-bills/${b.id}/unskip`, { method: "POST", body: { month } }), `${b.name} voltou para “a pagar”.`)}
                        >
                          Desfazer
                        </Button>
                      )}
                      {b.payment?.isMe && (
                        <Button variant="ghost" size="sm" onClick={() => b.payment && openPayment(b.payment.expenseId)}>
                          Corrigir
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Expenses */}
          <section className="flex flex-col gap-2">
            <SectionTitle>{`Despesas · ${formatBRL(data.totalInMonthCents)}`}</SectionTitle>
            {data.paidInMonth.length > 0 && (
              <p className="text-[13.5px] text-muted">
                {data.paidInMonth.map((p) => `${p.isMe ? "Você pagou" : `${p.name} pagou`} ${formatBRL(p.paidCents)}`).join(" · ")}
              </p>
            )}
            {data.expenses.length === 0 ? (
              <EmptyState icon={Receipt} title="Nenhuma despesa neste mês" description="Comprou lâmina, produto, pagou a luz? Lance aqui ou mande no Telegram: “paguei lâminas 32”." />
            ) : (
              <ul className="sheet divide-y divide-rule">
                {data.expenses.map((e) => {
                  const Icon = categoryOf(e.category).icon;
                  const body = (
                    <>
                      <Icon className="size-5 shrink-0 text-muted" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-[580]">{e.description}</span>
                        <span className="block truncate text-[13px] text-muted">
                          {dayMonth(e.date)} · {e.paidBy.isMe ? "você pagou" : `${e.paidBy.name} pagou`}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="num block text-[16px] font-[620]">{formatBRL(e.amountCents)}</span>
                        <span className="num block text-[12.5px] text-muted">sua parte {formatBRL(e.myShareCents)}</span>
                      </span>
                    </>
                  );
                  return (
                    <li key={e.id}>
                      {e.canEdit ? (
                        <button type="button" onClick={() => setSheet({ kind: "expense", expense: e })} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-sunk/60 sm:px-5">
                          {body}
                        </button>
                      ) : (
                        <div className="flex min-h-16 items-center gap-3 px-4 py-3 sm:px-5">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Settlements */}
          {data.settlements.length > 0 && (
            <section className="flex flex-col gap-2">
              <SectionTitle>Acertos</SectionTitle>
              <ul className="sheet divide-y divide-rule">
                {data.settlements.map((s) => (
                  <li key={s.id} className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                    <Handshake className="size-5 shrink-0 text-shared-text" aria-hidden />
                    <span className="min-w-0 flex-1 text-[14.5px]">
                      {s.from.isMe ? "Você" : s.from.name} pagou {s.to.isMe ? "você" : s.to.name}
                      <span className="block text-[13px] text-muted">
                        {dayMonth(s.date)} · {paymentLabel(s.paymentMethod)}
                      </span>
                    </span>
                    <span className="num shrink-0 text-[16px] font-[620]">{formatBRL(s.amountCents)}</span>
                    {s.canEdit && (
                      <Button variant="ghost" size="sm" onClick={() => setRemoving(s)} aria-label={`Apagar o acerto de ${formatBRL(s.amountCents)}`}>
                        Apagar
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Mural */}
          <section className="flex flex-col gap-2">
            <SectionTitle
              action={
                <Link to="/configuracoes/historico?aba=mural" className="text-[13.5px] font-[560] text-shared-text underline-offset-4 hover:underline">
                  Ver tudo e desfazer
                </Link>
              }
            >
              Mural da barbearia
            </SectionTitle>
            {(mural.data ?? []).length === 0 ? (
              <p className="sheet flex items-center gap-2 px-4 py-4 text-[14px] text-muted">
                <Megaphone className="size-4" aria-hidden /> O que cada sócio lançar, editar ou desfazer nas contas aparece aqui.
              </p>
            ) : (
              <ul className="sheet divide-y divide-rule">
                {(mural.data ?? []).slice(0, 8).map((m) => (
                  <li key={m.id} className="px-4 py-3 text-[14px] sm:px-5">
                    <span className="font-[600]">{m.author.isMe ? "Você" : m.author.name || "Ex-sócio"}</span>{" "}
                    <span className={cn(m.undoneAt && "text-faint line-through")}>{m.summary.charAt(0).toLowerCase() + m.summary.slice(1)}</span>
                    {m.undoneAt && <span className="ml-1.5 text-[12px] text-muted">(desfeito)</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {data && sheet?.kind === "expense" && <ExpenseSheet expense={sheet.expense} today={data.today} partners={activePartners} onClose={() => setSheet(null)} onSaved={done} />}
      {data && sheet?.kind === "pay" && month && <PayBillSheet bill={sheet.bill} month={month} today={data.today} onClose={() => setSheet(null)} onSaved={done} />}
      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        loading={busy}
        confirmLabel="Apagar acerto"
        title="Apagar este acerto?"
        description={removing ? `${removing.from.isMe ? "Você" : removing.from.name} pagou ${formatBRL(removing.amountCents)} a ${removing.to.isMe ? "você" : removing.to.name}. O saldo entre os sócios volta a como era antes dele. Dá para desfazer no Histórico.` : ""}
        onConfirm={() => removing && run(() => api(`/shared/settlements/${removing.id}`, { method: "DELETE" }), "Acerto apagado.")}
      />
      {data && sheet?.kind === "settle" && <SettlementSheet balance={data.balance} today={data.today} onClose={() => setSheet(null)} onSaved={done} />}
    </div>
  );
}
