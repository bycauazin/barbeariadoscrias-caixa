import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "./cut";

/*
 * The Relatórios screen of the app, drawn in HTML for the landing (same tiles and charts as
 * features/reports/ReportsPage.tsx, with made-up numbers of one barber's month). When it reaches the
 * screen, the numbers count up, the bars grow and the busy hours light up, once. Still under reduced motion.
 */

const TILES = [
  { label: "Faturamento", cents: 642000, change: 12 },
  { label: "Atendimentos", count: 138, change: 8 },
  { label: "Ticket médio", cents: 4652, change: 4 },
  { label: "Seu lucro", cents: 498000, change: -3 },
] as const;

// Revenue per day of the month (R$), Sundays closed.
const DAYS = [180, 240, 210, 0, 260, 320, 410, 200, 230, 0, 250, 300, 390, 450, 190, 220, 0, 270, 340, 420, 470, 210, 260, 0, 280, 330, 440, 490];
const MAX_DAY = Math.max(...DAYS);

const HOURS = ["9h", "11h", "13h", "15h", "17h", "19h"];
const WEEK = ["S", "T", "Q", "Q", "S", "S"];
// How busy each weekday × hour is (0..4).
const HEAT = [
  [0, 1, 1, 1, 2, 2],
  [1, 1, 0, 1, 2, 3],
  [1, 1, 1, 1, 2, 3],
  [1, 2, 1, 2, 3, 4],
  [2, 2, 2, 3, 4, 4],
  [3, 4, 3, 4, 3, 2],
];

const brl = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function useOnce() {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        setOn(true);
        io.disconnect();
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, on };
}

/** A number that counts up to `to` in 0.9 s once `on` turns true. */
function Count({ to, on, format }: { to: number; on: boolean; format: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !on) return undefined;
    if (prefersReducedMotion()) {
      el.textContent = format(to);
      return undefined;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 900);
      el.textContent = format(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [on, to, format]);
  return <span ref={ref}>{format(prefersReducedMotion() ? to : 0)}</span>;
}

const count = (n: number) => String(n);

export function ReportsDash({ className }: { className?: string }) {
  const { ref, on } = useOnce();
  return (
    <div ref={ref} data-on={on || undefined} className={cn("dash border border-rule bg-paper text-ink", className)} aria-hidden="true">
      <div className="flex items-center justify-between gap-3 border-b border-rule px-4 py-3">
        <span className="display text-[22px] leading-none uppercase">Relatórios</span>
        <span className="flex gap-1 bg-sunk p-1 text-[12px] font-[620]">
          <span className="px-2 py-1 text-muted">Hoje</span>
          <span className="px-2 py-1 text-muted">7 dias</span>
          <span className="bg-paper px-2 py-1">Mês</span>
        </span>
      </div>

      <div className="grid grid-cols-2 border-b border-rule sm:grid-cols-4">
        {TILES.map((t, i) => (
          <div key={t.label} className={cn("flex flex-col gap-1 border-rule p-3 sm:p-4", i % 2 === 0 && "border-r", i < 2 && "border-b sm:border-b-0", i === 1 && "sm:border-r")}>
            <span className="text-[11.5px] font-[620] tracking-[0.04em] text-muted uppercase">{t.label}</span>
            <span className="num text-[19px] font-[680] leading-tight sm:text-[21px]">
              {"cents" in t ? <Count to={t.cents} on={on} format={brl} /> : <Count to={t.count} on={on} format={count} />}
            </span>
            <span className={cn("flex items-center gap-0.5 text-[12px] font-[620]", t.change >= 0 ? "text-pos" : "text-neg")}>
              {t.change >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
              {Math.abs(t.change)}% no mês
            </span>
          </div>
        ))}
      </div>

      <div className="grid gap-px bg-rule md:grid-cols-[1.5fr_1fr]">
        <div className="flex flex-col gap-3 bg-paper p-4">
          <span className="text-[13px] font-[650]">Faturamento por dia</span>
          <div className="flex h-28 items-end gap-[3px]">
            {DAYS.map((v, i) => (
              <span
                key={i}
                className={cn("dash-bar flex-1", v === MAX_DAY ? "bg-accent" : "bg-ink/80")}
                style={{ "--h": `${Math.max(2, (v / MAX_DAY) * 100)}%`, "--i": i } as CSSProperties}
              />
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-3 bg-paper p-4">
          <span className="text-[13px] font-[650]">Horários cheios</span>
          <div className="grid grid-cols-[auto_repeat(6,1fr)] gap-[3px] text-[10px] text-muted">
            <span />
            {HOURS.map((h) => (
              <span key={h} className="text-center">
                {h}
              </span>
            ))}
            {HEAT.map((row, r) => (
              <Row key={r} day={WEEK[r]!} row={row} r={r} />
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule px-4 py-3 text-[13px]">
        <span className="font-[650]">Clientes sumidos</span>
        <span className="text-muted">
          João, 41 dias · Marcos, 38 dias · <span className="text-accent-text">mande um oi</span>
        </span>
      </div>
    </div>
  );
}

function Row({ day, row, r }: { day: string; row: number[]; r: number }) {
  return (
    <>
      <span className="pr-1 leading-[18px]">{day}</span>
      {row.map((v, c) => (
        <span key={c} className="dash-heat h-[18px]" style={{ "--v": v / 4, "--i": r * 6 + c } as CSSProperties} />
      ))}
    </>
  );
}
