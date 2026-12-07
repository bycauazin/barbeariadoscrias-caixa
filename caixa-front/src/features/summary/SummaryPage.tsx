import { ArrowRight, CalendarClock, HandCoins, House, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { PepperBookIcon } from "@/features/pimenta/PepperIcon";
import { NoShop } from "@/features/shop/NoShop";
import { cn } from "@/lib/cn";
import { formatBRL } from "@/lib/money";
import { useApi } from "@/lib/use-api";
import type { AppointmentDay, Report, SharedOverview, TabOverview } from "@/types/api";

const DAY = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
const civil = (date: string) => new Date(`${date}T12:00:00Z`);
const dayMonth = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/** One block of the summary: a title row that leads to the full screen, and its content. */
function Block({ to, icon: Icon, title, link, tone = "plain", className, children }: { to: string; icon: LucideIcon; title: string; link: string; tone?: "plain" | "pepper" | "shared"; className?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className={cn("sheet flex flex-col overflow-hidden", className)}>
      <Link to={to} className="group flex min-h-14 items-center gap-2.5 border-b border-rule px-4 transition-colors hover:bg-sunk/60 sm:px-5">
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-full",
            tone === "pepper" ? "bg-accent-soft text-accent" : tone === "shared" ? "bg-shared-soft text-shared-text" : "bg-sunk text-muted",
          )}
          aria-hidden
        >
          <Icon className="size-[22px]" />
        </span>
        <span className="flex-1 text-[15px] font-[620]">{title}</span>
        <span className="flex items-center gap-1 text-[13px] font-[560] text-muted transition-colors group-hover:text-ink">
          {link} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </span>
      </Link>
      <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">{children}</div>
    </section>
  );
}

/** A label and a number, side by side (a line of a block). */
function Line({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-[14px]">
      <span className="min-w-0 text-muted">{label}</span>
      <span className="num shrink-0 font-[620]">{children}</span>
    </div>
  );
}

/**
 * Resumo: everything in one place, like the summary of a notebook's first
 * page. The barber's own day and month, their Livro da Pimenta, and their
 * position in the shop's bills (the shared part, in blue). Each block leads
 * to its screen. Only the barber's own numbers (the shared block is what the
 * Contas screen already shows them); never a partner's revenue.
 */
export function SummaryPage() {
  const { user } = useAuth();
  const shop = Boolean(user?.shop);
  const day = useApi<AppointmentDay>(shop ? "/appointments" : null);
  const month = useApi<Report>(shop ? "/reports" : null, { preset: "month" });
  const pimenta = useApi<TabOverview>(shop ? "/pimenta" : null);
  const bills = useApi<SharedOverview>(shop ? "/shared" : null);
  if (!user?.shop) return <NoShop />;

  const closing = day.data?.closing;
  const pending = (bills.data?.bills ?? []).filter((b) => b.status === "PENDING").sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const pendingCents = pending.reduce((sum, b) => sum + b.amountCents, 0);
  const myDebts = (bills.data?.balance.debts ?? []).filter((d) => d.from.isMe || d.to.isMe);

  return (
    <div className="flex flex-col gap-5">
      <div className="min-w-0">
        <p className="label truncate">Resumo · {user.shop.name}</p>
        <h1 className="display text-[30px] first-letter:uppercase sm:text-[34px]">{day.data ? DAY.format(civil(day.data.today)) : " "}</h1>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* The day and the month */}
        <Block to="/hoje" icon={House} title="Seu dia" link="Hoje" className="md:col-span-2">
          {day.error ? (
            <ErrorState error={day.error} onRetry={day.reload} />
          ) : !closing ? (
            <Skeleton className="h-24" />
          ) : (
            <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
              <div>
                <span className="label block">Seu caixa hoje</span>
                <span className="display num block text-[44px] leading-none">{formatBRL(closing.totalCents)}</span>
                <span className="mt-1 block text-[13.5px] text-muted">
                  {closing.count} {closing.count === 1 ? "atendimento" : "atendimentos"}
                  {closing.owedCents > 0 && (
                    <>
                      {" · "}
                      <span className="text-neg">{formatBRL(closing.owedCents)} no fiado</span>
                    </>
                  )}
                  {closing.receivedCents > 0 && ` · ${formatBRL(closing.receivedCents)} recebido do fiado`}
                </span>
              </div>
              <div className="flex flex-col gap-1.5 border-t border-rule pt-3 sm:min-w-64 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5">
                {month.data ? (
                  <>
                    <Line label="Faturado no mês">{formatBRL(month.data.totals.revenueCents)}</Line>
                    <Line label="Sua parte das contas">−{formatBRL(month.data.profit.mySharedExpensesCents)}</Line>
                    <Line label={<span className="font-[600] text-ink">Seu lucro no mês</span>}>{formatBRL(month.data.profit.profitCents)}</Line>
                  </>
                ) : month.error ? (
                  <span className="text-[13px] text-muted">Não deu para carregar o mês.</span>
                ) : (
                  <Skeleton className="h-16" />
                )}
              </div>
            </div>
          )}
        </Block>

        {/* Livro da Pimenta */}
        <Block to="/pimenta" icon={PepperBookIcon} title="Livro da Pimenta" link="Abrir" tone="pepper">
          {pimenta.error ? (
            <ErrorState error={pimenta.error} onRetry={pimenta.reload} />
          ) : !pimenta.data ? (
            <Skeleton className="h-24" />
          ) : pimenta.data.clients.length === 0 ? (
            <p className="text-[14px] text-muted">Ninguém te deve. Quando alguém pagar só uma parte, toque em “Fiado” ao lançar.</p>
          ) : (
            <>
              <div>
                <span className="label block">Te devem</span>
                <span className="display num block text-[36px] leading-none text-neg">{formatBRL(pimenta.data.totalCents)}</span>
              </div>
              <ul className="flex flex-col gap-1.5">
                {pimenta.data.clients.slice(0, 3).map((c) => (
                  <li key={c.id}>
                    <Link to={`/pimenta?cliente=${c.id}`} className="flex items-baseline justify-between gap-3 rounded-sm text-[14px] hover:underline">
                      <span className="min-w-0 truncate">
                        {c.name}
                        {c.since && <span className="text-muted"> · desde {dayMonth(c.since)}</span>}
                      </span>
                      <span className="num shrink-0 font-[620]">{formatBRL(c.balanceCents)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {pimenta.data.clients.length > 3 && <span className="text-[13px] text-muted">e mais {pimenta.data.clients.length - 3}</span>}
            </>
          )}
        </Block>

        {/* Contas da barbearia (shared: blue) */}
        <Block to="/contas" icon={HandCoins} title="Contas da barbearia" link="Contas" tone="shared">
          {bills.error ? (
            <ErrorState error={bills.error} onRetry={bills.reload} />
          ) : !bills.data ? (
            <Skeleton className="h-24" />
          ) : (
            <>
              <div className="flex flex-col gap-1.5">
                {myDebts.length === 0 ? (
                  <p className="text-[14px] font-[560]">Tudo acertado entre os sócios.</p>
                ) : (
                  myDebts.map((d) => (
                    <p key={`${d.from.id}:${d.to.id}`} className="flex items-baseline justify-between gap-3 text-[14px]">
                      <span className="min-w-0">{d.from.isMe ? `Você deve a ${d.to.name}` : `${d.from.name} te deve`}</span>
                      <span className={cn("num shrink-0 text-[16px] font-[650]", d.from.isMe ? "text-neg" : "text-pos")}>{formatBRL(d.amountCents)}</span>
                    </p>
                  ))
                )}
              </div>
              <div className="flex items-start gap-2 rounded-sm bg-sunk px-3 py-2.5 text-[13.5px]">
                <CalendarClock className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
                {pending.length === 0 ? (
                  <span>Nenhuma conta fixa a pagar este mês.</span>
                ) : (
                  <span>
                    {pending.length} {pending.length === 1 ? "conta fixa a pagar" : "contas fixas a pagar"}: <strong className="num">{formatBRL(pendingCents)}</strong>
                    <span className="block text-muted">
                      Próxima: {pending[0]?.name} · dia {pending[0] ? dayMonth(pending[0].dueDate) : ""}
                    </span>
                  </span>
                )}
              </div>
            </>
          )}
        </Block>
      </div>
    </div>
  );
}
