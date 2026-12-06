import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  CalendarRange,
  ChartColumn,
  Clock,
  Crown,
  type LucideIcon,
  Minus,
  PiggyBank,
  Receipt,
  Scissors,
  Trophy,
  UserRoundX,
  Users,
  Wallet,
} from "lucide-react";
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
import { serviceIcon } from "@/features/services/service-icons";
import { PAYMENT_METHODS, paymentLabel } from "@/lib/payments";
import { useApi } from "@/lib/use-api";
import type { Report } from "@/types/api";
import { BarList, DailyBars, WeekHourHeatmap } from "./charts";
import { civil, dm, WEEKDAYS } from "./days";

type Preset = "today" | "7d" | "month" | "custom";
const PRESETS: readonly { key: Preset; label: string }[] = [
  { key: "today", label: "Hoje" },
  { key: "7d", label: "7 dias" },
  { key: "month", label: "Mês" },
  { key: "custom", label: "Datas" },
];

const paymentIcon = (key: string): LucideIcon => PAYMENT_METHODS.find((m) => m.key === key)?.icon ?? Wallet;

/** "↗ +12,5%" in green, "↘ −8%" in wine, "= 0%" neutral; "vs. anterior" after it. */
function Change({ value, onDark = false }: { value: number | null; onDark?: boolean }) {
  if (value === null) return <span className={onDark ? "text-bg/70" : "text-faint"}>sem base para comparar</span>;
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus;
  const tone = onDark ? "bg-bg/12 text-bg" : value > 0 ? "bg-pos-soft text-pos" : value < 0 ? "bg-danger-soft text-danger" : "bg-sunk text-muted";
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className={cn("num inline-flex items-center gap-0.5 rounded-full py-0.5 pr-2 pl-1 text-[12px] font-[650]", tone)}>
        <Icon className="size-3.5" aria-hidden />
        {value > 0 ? "+" : ""}
        {value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%
      </span>
      <span className={onDark ? "text-bg/70" : "text-faint"}>vs. anterior</span>
    </span>
  );
}

function Tile({ label, value, hint, icon: Icon, dark = false }: { label: string; value: ReactNode; hint: ReactNode; icon: LucideIcon; dark?: boolean }) {
  return (
    <div className={cn("flex flex-col gap-2 rounded-[var(--radius-lg)] border px-4 py-3.5 sm:px-5", dark ? "border-ink bg-ink text-bg" : "sheet")}>
      <div className="flex items-center justify-between gap-2">
        <p className={cn("text-[12.5px] font-[560]", dark ? "text-bg/75" : "text-muted")}>{label}</p>
        <span className={cn("grid size-7 place-items-center rounded-md", dark ? "bg-bg/12" : "bg-sunk text-ink")} aria-hidden>
          <Icon className="size-4" />
        </span>
      </div>
      <p className="display num text-[24px] leading-none whitespace-nowrap min-[400px]:text-[28px] sm:text-[32px]">{value}</p>
      <div className="text-[12.5px]">{hint}</div>
    </div>
  );
}

/** One short highlight: an icon, what it is, the answer, and a detail. */
function Highlight({ icon: Icon, label, value, detail }: { icon: LucideIcon; label: string; value: ReactNode; detail: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-[var(--radius-lg)] border border-rule bg-paper px-3.5 py-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-text" aria-hidden>
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0">
        <p className="text-[12px] text-muted">{label}</p>
        <p className="truncate text-[15px] font-[640]">{value}</p>
        <p className="num truncate text-[12.5px] text-muted">{detail}</p>
      </div>
    </div>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

function Avatar({ name, tone = "neutral" }: { name: string; tone?: "neutral" | "accent" }) {
  return (
    <span
      className={cn("grid size-8 shrink-0 place-items-center rounded-full text-[12px] font-[650]", tone === "accent" ? "bg-accent text-accent-ink" : "bg-sunk text-muted")}
      aria-hidden
    >
      {initials(name)}
    </span>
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
          <p className="-mt-2 flex items-start gap-1.5 text-[13.5px] text-muted">
            <CalendarRange className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
            {data.period.from === data.period.to ? formatDate(data.period.from) : `${formatDate(data.period.from)} a ${formatDate(data.period.to)}`} · comparado com{" "}
            {data.previous.from === data.previous.to ? formatDate(data.previous.from) : `${formatDate(data.previous.from)} a ${formatDate(data.previous.to)}`}
            </span>
          </p>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Seu lucro" icon={PiggyBank} dark value={formatBRL(data.profit.profitCents)} hint={<Change value={data.change.profit} onDark />} />
            <Tile label="Faturamento" icon={Wallet} value={formatBRL(data.totals.revenueCents)} hint={<Change value={data.change.revenue} />} />
            <Tile
              label="Atendimentos"
              icon={Scissors}
              value={data.totals.count}
              hint={
                <>
                  <Change value={data.change.count} />
                  {data.totals.courtesyCount > 0 && <span className="mt-1 block text-[12px] text-muted">{data.totals.courtesyCount === 1 ? "1 cortesia" : `${data.totals.courtesyCount} cortesias`}</span>}
                </>
              }
            />
            <Tile label="Ticket médio" icon={Receipt} value={data.totals.averageTicketCents === null ? "—" : formatBRL(data.totals.averageTicketCents)} hint={<Change value={data.change.averageTicket} />} />
          </div>
          <p className="-mt-2 text-[12.5px] text-muted">
            Lucro = faturamento {formatBRL(data.profit.revenueCents)} − sua parte nas despesas {formatBRL(data.profit.mySharedExpensesCents)}
          </p>

          {data.totals.count > 0 && <Highlights data={data} />}

          {data.totals.count === 0 ? (
            <EmptyState icon={ChartColumn} title="Nenhum atendimento neste período" description="Os gráficos aparecem quando você lançar atendimentos." />
          ) : (
            <>
              {data.byDay.length > 1 && (
                <Card>
                  <CardHeader icon={CalendarDays} title="Faturamento por dia" description="Toque numa barra para ver o dia." />
                  <div className="px-4 py-4 sm:px-5">
                    <DailyBars days={data.byDay} />
                  </div>
                </Card>
              )}

              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader icon={Scissors} title="Por serviço" description="O que mais rendeu." />
                  <div className="px-4 py-4 sm:px-5">
                    <BarList
                      empty="Nenhum serviço no período."
                      rows={data.byService.slice(0, 10).map((s) => ({ key: s.name, label: s.name, valueCents: s.revenueCents, detail: `${s.count}×`, icon: serviceIcon(s.icon) }))}
                    />
                  </div>
                </Card>
                <Card>
                  <CardHeader icon={Wallet} title="Por forma de pagamento" description="Como os clientes pagaram." />
                  <div className="px-4 py-4 sm:px-5">
                    <BarList
                      empty="Nenhum pagamento no período."
                      rows={data.byPayment
                        .filter((p) => p.count > 0)
                        .sort((a, b) => b.revenueCents - a.revenueCents)
                        .map((p) => ({ key: p.method, label: paymentLabel(p.method), valueCents: p.revenueCents, detail: `${p.count}×`, icon: paymentIcon(p.method) }))}
                    />
                  </div>
                </Card>
              </div>

              <Card>
                <CardHeader icon={Clock} title="Movimento" description="Atendimentos por dia da semana e horário." />
                <div className="px-4 py-4 sm:px-5">
                  <WeekHourHeatmap grid={data.weekdayHour} />
                </div>
              </Card>
            </>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader icon={Trophy} title="Melhores clientes" description="Quem mais gastou no período." />
              {data.topClients.length === 0 ? (
                <p className="flex items-center gap-2 px-5 py-4 text-[14px] text-muted">
                  <Users className="size-4 shrink-0" aria-hidden /> Nenhum cliente com nome no período. Ponha o nome ao lançar para ver aqui.
                </p>
              ) : (
                <ol className="divide-y divide-rule">
                  {data.topClients.map((c, i) => (
                    <li key={c.id} className="flex items-center gap-3 px-5 py-2.5 text-[14px]">
                      <span className={cn("num flex w-5 justify-center text-[13px] font-[650]", i === 0 ? "text-accent-text" : "text-faint")}>
                        {i === 0 ? <Crown className="size-4" aria-label="1º" /> : `${i + 1}º`}
                      </span>
                      <Avatar name={c.name} tone={i === 0 ? "accent" : "neutral"} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-[560]">{c.name}</span>
                        <span className="block text-[12.5px] text-muted">{c.visits === 1 ? "1 visita" : `${c.visits} visitas`}</span>
                      </span>
                      <span className="num font-[620]">{formatBRL(c.totalCents)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
            <Card>
              <CardHeader
                icon={UserRoundX}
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
                      <Avatar name={c.name} />
                      <span className="min-w-0 flex-1 truncate font-[560]">{c.name}</span>
                      <span className={cn("num rounded-full px-2 py-0.5 text-[12px] font-[600]", c.daysAway > 60 ? "bg-danger-soft text-danger" : "bg-neg-soft text-neg")}>há {c.daysAway} dias</span>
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

/**
 * "Destaques": the answers people look for, written out (melhor dia, serviço que mais rendeu,
 * horário mais cheio, forma de pagamento mais usada). Only those with data.
 */
function Highlights({ data }: { data: Report }) {
  const items: { icon: LucideIcon; label: string; value: ReactNode; detail: ReactNode; key: string }[] = [];
  const bestDay = data.byDay.reduce<(typeof data.byDay)[number] | null>((b, d) => (d.revenueCents > (b?.revenueCents ?? 0) ? d : b), null);
  if (bestDay && data.byDay.length > 1) {
    items.push({
      key: "day",
      icon: Trophy,
      label: "Melhor dia",
      value: `${WEEKDAYS[civil(bestDay.date).getUTCDay()]} ${dm(bestDay.date)}`,
      detail: `${formatBRL(bestDay.revenueCents)} · ${bestDay.count} ${bestDay.count === 1 ? "atendimento" : "atendimentos"}`,
    });
  }
  const topService = data.byService[0];
  if (topService) {
    items.push({ key: "service", icon: serviceIcon(topService.icon), label: "Serviço que mais rendeu", value: topService.name, detail: `${formatBRL(topService.revenueCents)} · ${topService.count}×` });
  }
  let peak = { day: 0, hour: 0, n: 0 };
  data.weekdayHour.forEach((row, day) => row.forEach((n, hour) => n > peak.n && (peak = { day, hour, n })));
  if (peak.n > 0) {
    items.push({ key: "hour", icon: Clock, label: "Horário mais cheio", value: `${WEEKDAYS[peak.day]}, ${peak.hour}h`, detail: `${peak.n} ${peak.n === 1 ? "atendimento" : "atendimentos"}` });
  }
  const topPay = [...data.byPayment].sort((a, b) => b.count - a.count)[0];
  if (topPay && topPay.count > 0) {
    items.push({ key: "pay", icon: paymentIcon(topPay.method), label: "Pagamento mais usado", value: paymentLabel(topPay.method), detail: `${topPay.count}× · ${formatBRL(topPay.revenueCents)}` });
  }
  if (items.length === 0) return null;
  return (
    <section aria-label="Destaques" className="grid grid-cols-1 gap-2.5 min-[480px]:grid-cols-2 lg:grid-cols-4">
      {items.map(({ key, ...item }) => (
        <Highlight key={key} {...item} />
      ))}
    </section>
  );
}
