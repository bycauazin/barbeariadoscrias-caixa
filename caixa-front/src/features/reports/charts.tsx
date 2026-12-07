import { Clock, Flame, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { formatBRL } from "@/lib/money";
import { civil, dm, WEEKDAY_NAMES, WEEKDAYS } from "./days";

/**
 * Report charts in plain SVG/CSS (no chart library). Magnitude only, so one
 * hue: the ink (grafite/osso), lighter → darker; the pole red marks only the
 * one thing to look at (the best day, the leader of a list) and the "Movimento" map. Thin bars with
 * rounded data ends on a baseline, 2px gaps, recessive axes, values in text colors.
 * Every chart has a readout (hover or tap) and the numbers are also in a
 * table or list next to it, so nothing depends on seeing the color.
 */


/** Revenue per day: vertical bars, the best day in red, a dashed line at the average, a readout on hover/tap. */
export function DailyBars({ days }: { days: readonly { date: string; revenueCents: number; count: number }[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((d) => d.revenueCents));
  const best = days.reduce((b, d, i) => (d.revenueCents > (days[b]?.revenueCents ?? 0) ? i : b), 0);
  const W = 640;
  const H = 180;
  const slot = W / Math.max(1, days.length);
  const bar = Math.max(2, Math.min(28, slot - 2));
  const shown = active ?? best;
  const current = days[shown];
  const every = Math.ceil(days.length / 8);
  const worked = days.filter((d) => d.revenueCents > 0);
  const average = worked.length ? worked.reduce((sum, d) => sum + d.revenueCents, 0) / worked.length : 0;
  const avgY = H - (average / max) * (H - 8);

  return (
    <figure className="flex flex-col gap-2">
      <p className="min-h-5 text-[13.5px] text-muted" aria-live="polite">
        {current && (
          <>
            <span className="font-[600] text-ink">
              {WEEKDAYS[civil(current.date).getUTCDay()]} {dm(current.date)}
            </span>{" "}
            · <span className="num font-[600] text-ink">{formatBRL(current.revenueCents)}</span> · {current.count} {current.count === 1 ? "atendimento" : "atendimentos"}
            {active === null && " (melhor dia)"}
          </>
        )}
      </p>
      <svg viewBox={`0 0 ${W} ${H + 22}`} className="h-auto w-full" role="img" aria-label="Faturamento por dia" onMouseLeave={() => setActive(null)}>
        <line x1={0} x2={W} y1={H} y2={H} className="stroke-rule" strokeWidth={1} />
        {days.map((d, i) => {
          const h = d.revenueCents > 0 ? Math.max(3, (d.revenueCents / max) * (H - 8)) : 0;
          const x = i * slot + (slot - bar) / 2;
          const r = Math.min(4, bar / 2, h);
          return (
            <g key={d.date} onMouseEnter={() => setActive(i)} onClick={() => setActive(i)} className="cursor-pointer">
              {/* Hit target: the whole column, bigger than the bar. */}
              <rect x={i * slot} y={0} width={slot} height={H} fill="transparent" />
              {h > 0 && (
                <path
                  d={`M${x},${H} V${H - h + r} Q${x},${H - h} ${x + r},${H - h} H${x + bar - r} Q${x + bar},${H - h} ${x + bar},${H - h + r} V${H} Z`}
                  className={cn("transition-opacity", i === best ? "fill-accent" : "fill-ink", shown === i ? "opacity-100" : i === best ? "opacity-85" : "opacity-45")}
                />
              )}
              {(i % every === 0 || i === days.length - 1) && (
                <text x={i * slot + slot / 2} y={H + 16} textAnchor="middle" className="fill-faint text-[11px]">
                  {dm(d.date)}
                </text>
              )}
            </g>
          );
        })}
        {average > 0 && worked.length > 1 && (
          <g className="pointer-events-none">
            <line x1={0} x2={W} y1={avgY} y2={avgY} className="stroke-ink" strokeWidth={1} strokeDasharray="5 4" opacity={0.5} />
            <text x={W - 2} y={avgY - 5} textAnchor="end" className="fill-muted text-[11px] font-[600]">
              média {formatBRL(Math.round(average))}
            </text>
          </g>
        )}
      </svg>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-faint" aria-hidden>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-accent" /> melhor dia
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 border-t border-dashed border-ink/60" /> média dos dias trabalhados
        </span>
      </div>
      <details className="text-[13px]">
        <summary className="min-h-10 cursor-pointer py-2 text-muted hover:text-ink">Ver em tabela</summary>
        <table className="w-full text-left">
          <thead className="text-faint">
            <tr>
              <th className="py-1 font-[500]">Dia</th>
              <th className="py-1 text-right font-[500]">Atendimentos</th>
              <th className="py-1 text-right font-[500]">Faturamento</th>
            </tr>
          </thead>
          <tbody className="num">
            {days.map((d) => (
              <tr key={d.date} className="border-t border-rule">
                <td className="py-1">
                  {WEEKDAYS[civil(d.date).getUTCDay()]} {dm(d.date)}
                </td>
                <td className="py-1 text-right">{d.count}</td>
                <td className="py-1 text-right">{formatBRL(d.revenueCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/**
 * A ranked list with a thin bar per row (por serviço, por forma de pagamento): an icon, the label and the
 * value always written, the share in %. The leader's bar is red; the others ink.
 */
export function BarList({
  rows,
  empty,
  fill = false,
}: {
  rows: readonly { key: string; label: string; valueCents: number; detail: string; icon?: LucideIcon }[];
  empty: string;
  /** Spread the rows over the card's height (when it stands beside a taller card). */
  fill?: boolean;
}) {
  const max = Math.max(1, ...rows.map((r) => r.valueCents));
  const total = rows.reduce((s, r) => s + r.valueCents, 0);
  if (rows.length === 0 || total === 0) return <p className="py-2 text-[14px] text-muted">{empty}</p>;
  return (
    <ul className={cn("flex flex-col gap-3.5", fill && rows.length > 1 && "flex-1 justify-between")}>
      {rows.map((r, i) => {
        const Icon = r.icon;
        const share = Math.round((r.valueCents / total) * 100);
        return (
          <li key={r.key} className="flex items-center gap-3">
            {Icon && (
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-md", i === 0 ? "bg-accent-soft text-accent-text" : "bg-sunk text-muted")} aria-hidden>
                <Icon className="size-[18px]" />
              </span>
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3 text-[14px]">
                <span className="min-w-0 truncate font-[560]">
                  {r.label} <span className="text-[12.5px] font-[450] text-muted">{r.detail}</span>
                </span>
                <span className="num shrink-0 font-[620]">{formatBRL(r.valueCents)}</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-1.5 flex-1 rounded-full bg-sunk">
                  <div className={cn("h-1.5 rounded-full", i === 0 ? "bg-accent" : "bg-ink/55")} style={{ width: `${Math.max(1, (r.valueCents / max) * 100)}%` }} />
                </div>
                <span className="num w-9 text-right text-[12px] text-muted">{share}%</span>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * "Movimento": appointments per weekday × hour. The accent red, faint → strong
 * (count), cells with a 2px gap; a readout on hover/tap and a legend.
 * Monday first (a barbershop's week); only the hours with any movement,
 * at least 9h–19h.
 */
export function WeekHourHeatmap({ grid }: { grid: readonly (readonly number[])[] }) {
  const [active, setActive] = useState<{ day: number; hour: number } | null>(null);
  const order = [1, 2, 3, 4, 5, 6, 0];
  const used = grid.flatMap((row) => row.map((n, h) => (n > 0 ? h : -1))).filter((h) => h >= 0);
  const first = Math.min(9, ...used);
  const last = Math.max(19, ...used);
  const hours = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const max = Math.max(1, ...grid.flat());
  const level = (n: number) => (n === 0 ? 0 : 18 + Math.round((n / max) * 82));
  const red = (pct: number) => (pct === 0 ? "var(--sunk)" : `color-mix(in oklab, var(--accent) ${pct}%, var(--sunk))`);
  const peak = (() => {
    let best = { day: 6, hour: 10, n: 0 };
    grid.forEach((row, day) => row.forEach((n, hour) => n > best.n && (best = { day, hour, n })));
    return best;
  })();
  const shown = active ?? (peak.n > 0 ? peak : null);
  const shownCount = shown ? (grid[shown.day]?.[shown.hour] ?? 0) : 0;

  return (
    <figure className="flex flex-col gap-2">
      <p className="flex min-h-5 items-center gap-1.5 text-[13.5px] text-muted" aria-live="polite">
        {shown && (
          <>
            {!active ? <Flame className="size-4 shrink-0 text-accent-text" aria-hidden /> : <Clock className="size-4 shrink-0" aria-hidden />}
            <span>
              <span className="font-[600] text-ink">
                {WEEKDAY_NAMES[shown.day]}, {shown.hour}h
              </span>
              : {shownCount} {shownCount === 1 ? "atendimento" : "atendimentos"}
              {!active && " · o horário mais cheio"}
            </span>
          </>
        )}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full table-fixed border-separate border-spacing-[3px] text-[11px]" style={{ minWidth: hours.length * 24 + 36 }} onMouseLeave={() => setActive(null)}>
          <thead>
            <tr>
              <th className="w-9" />
              {hours.map((h) => (
                <th key={h} scope="col" className="font-[500] text-faint">
                  {h % 2 === 0 ? `${h}h` : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {order.map((day) => (
              <tr key={day}>
                <th scope="row" className="pr-1.5 text-left font-[500] text-faint">
                  {WEEKDAYS[day]}
                </th>
                {hours.map((hour) => {
                  const n = grid[day]?.[hour] ?? 0;
                  const on = shown?.day === day && shown.hour === hour;
                  return (
                    <td key={hour} className="p-0">
                      <button
                        type="button"
                        aria-label={`${WEEKDAYS[day]} ${hour}h: ${n} ${n === 1 ? "atendimento" : "atendimentos"}`}
                        onMouseEnter={() => setActive({ day, hour })}
                        onFocus={() => setActive({ day, hour })}
                        onClick={() => setActive({ day, hour })}
                        className={cn("block h-7 w-full rounded-[4px] transition-transform hover:scale-110", on && "ring-2 ring-ink ring-offset-1 ring-offset-paper")}
                        style={{ background: red(level(n)) }}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center gap-1.5 text-[12px] text-faint" aria-hidden>
        menos
        {[0, 25, 50, 75, 100].map((p) => (
          <span key={p} className="size-3.5 rounded-[3px]" style={{ background: red(p === 0 ? 0 : 18 + Math.round(p * 0.82)) }} />
        ))}
        mais
      </div>
    </figure>
  );
}
