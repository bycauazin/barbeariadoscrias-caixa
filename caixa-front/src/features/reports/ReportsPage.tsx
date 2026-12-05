import { ArrowDownRight, ArrowUpRight, ChartColumn, UserRound } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Input } from "@/components/ui/Field";
import { Card, CardHeader, PageHeader } from "@/components/ui/Layout";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/States";
import { NoShop } from "@/features/shop/NoShop";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { paymentLabel } from "@/lib/payments";
import { useApi } from "@/lib/use-api";
import type { Report } from "@/types/api";
import { BarList, DailyBars, WeekHourHeatmap } from "./charts";

type Preset = "today" | "7d" | "month" | "custom";
const PRESETS: readonly { key: Preset; label: string }[] = [
  { key: "today", label: "Hoje" },
  { key: "7d", label: "7 dias" },
  { key: "month", label: "Mês" },
  { key: "custom", label: "Datas" },
];

/** "+12,5% vs. período anterior" — text colors, an arrow for the direction. */
function Change({ value }: { value: number | null }) {
  if (value === null) return <span>sem base para comparar</span>;
  const Icon = value >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span>
      <Icon className="mb-0.5 inline size-3.5" aria-hidden />
      <span className="num font-[600] text-ink">
        {value > 0 ? "+" : ""}
        {value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%
      </span>{" "}
      vs. anterior
    </span>
  );
}

function Tile({ label, value, hint, className }: { label: string; value: ReactNode; hint: ReactNode; className?: string }) {
  return (
    <div className={cn("sheet flex flex-col gap-1.5 px-4 py-3.5 sm:px-5", className)}>
      <p className="label">{label}</p>
      <p className="display num text-[24px] leading-none whitespace-nowrap min-[400px]:text-[28px] sm:text-[32px]">{value}</p>
      <p className="text-[12.5px] text-muted">{hint}</p>
    </div>
  );
}

/**
 * Relatórios (individual): only the barber's own appointments, and their
 * own part of the shop's expenses for the profit. Hoje / 7 dias / Mês or
 * free dates (?periodo=…&de=…&ate=…), compared with the period right before.
 */
export function ReportsPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const preset = (params.get("periodo") as Preset | null) ?? "month";
  const [from, setFrom] = useState(params.get("de") ?? "");
  const [to, setTo] = useState(params.get("ate") ?? "");
  const query = preset === "custom" ? (params.get("de") && params.get("ate") ? { from: params.get("de"), to: params.get("ate") } : null) : { preset };
  const { data, error, reload } = useApi<Report>(user?.shop && query ? "/reports" : null, query ?? undefined);
  if (!user?.shop) return <NoShop />;

  const choose = (key: Preset) => setParams(key === "month" ? {} : key === "custom" ? { periodo: "custom", ...(from && to ? { de: from, ate: to } : {}) } : { periodo: key }, { replace: true });
  const applyDates = (f: string, t: string) => {
    setFrom(f);
    setTo(t);
    if (f && t && f <= t) setParams({ periodo: "custom", de: f, ate: t }, { replace: true });
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Relatórios"
        description="Só os seus números: seus atendimentos e a sua parte nas despesas da barbearia. O sócio não vê nada daqui, e você não vê o dele."
      />

      {/* Filters: one row above the charts */}
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Período" className="flex gap-1 rounded-sm bg-sunk p-1">
          {PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              role="tab"
              aria-selected={preset === p.key}
              onClick={() => choose(p.key)}
              className={cn("min-h-11 rounded-sm px-3.5 text-[14px] transition-colors", preset === p.key ? "bg-paper font-[620] text-ink shadow-sm" : "text-muted hover:text-ink")}
            >
              {p.label}
            </button>
          ))}
        </div>
        {preset === "custom" && (
          <div className="flex items-center gap-2">
            <Input type="date" aria-label="De" value={from} max={to || undefined} onChange={(e) => applyDates(e.target.value, to)} className="w-auto" />
            <span className="text-muted">até</span>
            <Input type="date" aria-label="Até" value={to} min={from || undefined} onChange={(e) => applyDates(from, e.target.value)} className="w-auto" />
          </div>
        )}
      </div>

      {!query ? (
        <EmptyState icon={ChartColumn} title="Escolha as datas" description="Até 400 dias de uma vez." />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? (
        <Skeleton className="h-96" />
      ) : (
        <>
          <p className="-mt-2 text-[13.5px] text-muted">
            {data.period.from === data.period.to ? formatDate(data.period.from) : `${formatDate(data.period.from)} a ${formatDate(data.period.to)}`} · comparado com{" "}
            {data.previous.from === data.previous.to ? formatDate(data.previous.from) : `${formatDate(data.previous.from)} a ${formatDate(data.previous.to)}`}
          </p>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Faturamento" value={formatBRL(data.totals.revenueCents)} hint={<Change value={data.change.revenue} />} />
            <Tile label="Atendimentos" value={data.totals.count} hint={<Change value={data.change.count} />} />
            <Tile label="Ticket médio" value={data.totals.averageTicketCents === null ? "—" : formatBRL(data.totals.averageTicketCents)} hint={<Change value={data.change.averageTicket} />} />
            <Tile
              label="Seu lucro"
              value={formatBRL(data.profit.profitCents)}
              hint={<>sua parte nas despesas: {formatBRL(data.profit.mySharedExpensesCents)}</>}
            />
          </div>

          {data.totals.count === 0 ? (
            <EmptyState icon={ChartColumn} title="Nenhum atendimento neste período" description="Os gráficos aparecem quando você lançar atendimentos." />
          ) : (
            <>
              {data.byDay.length > 1 && (
                <Card>
                  <CardHeader title="Faturamento por dia" />
                  <div className="px-4 py-4 sm:px-5">
                    <DailyBars days={data.byDay} />
                  </div>
                </Card>
              )}

              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader title="Por serviço" />
                  <div className="px-4 py-4 sm:px-5">
                    <BarList
                      empty="Nenhum serviço no período."
                      rows={data.byService.slice(0, 10).map((s) => ({ key: s.name, label: s.name, valueCents: s.revenueCents, detail: `${s.count}×` }))}
                    />
                  </div>
                </Card>
                <Card>
                  <CardHeader title="Por forma de pagamento" />
                  <div className="px-4 py-4 sm:px-5">
                    <BarList
                      empty="Nenhum pagamento no período."
                      rows={data.byPayment.filter((p) => p.count > 0).map((p) => ({ key: p.method, label: paymentLabel(p.method), valueCents: p.revenueCents, detail: `${p.count}×` }))}
                    />
                  </div>
                </Card>
              </div>

              <Card>
                <CardHeader title="Movimento" description="Atendimentos por dia da semana e horário." />
                <div className="px-4 py-4 sm:px-5">
                  <WeekHourHeatmap grid={data.weekdayHour} />
                </div>
              </Card>
            </>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Melhores clientes" description="Quem mais gastou no período." />
              {data.topClients.length === 0 ? (
                <p className="px-5 py-4 text-[14px] text-muted">Nenhum cliente com nome no período. Ponha o nome ao lançar para ver aqui.</p>
              ) : (
                <ol className="divide-y divide-rule">
                  {data.topClients.map((c, i) => (
                    <li key={c.id} className="flex items-center gap-3 px-5 py-2.5 text-[14px]">
                      <span className="num w-5 text-faint">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate font-[560]">{c.name}</span>
                      <span className="text-[13px] text-muted">{c.visits}×</span>
                      <span className="num font-[620]">{formatBRL(c.totalCents)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
            <Card>
              <CardHeader
                title="Clientes sumidos"
                description="Não voltam há mais de 30 dias."
                actions={
                  <Link to="/clientes?filtro=sumidos" className="text-[13.5px] font-[560] text-accent-text underline-offset-4 hover:underline">
                    Ver todos
                  </Link>
                }
              />
              {data.goneClients.length === 0 ? (
                <p className="px-5 py-4 text-[14px] text-muted">Ninguém sumido. Boa!</p>
              ) : (
                <ul className="divide-y divide-rule">
                  {data.goneClients.slice(0, 8).map((c) => (
                    <li key={c.id} className="flex items-center gap-3 px-5 py-2.5 text-[14px]">
                      <UserRound className="size-4 shrink-0 text-muted" aria-hidden />
                      <span className="min-w-0 flex-1 truncate font-[560]">{c.name}</span>
                      <span className="text-[13px] text-muted">há {c.daysAway} dias</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
