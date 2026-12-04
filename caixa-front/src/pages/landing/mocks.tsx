import { Banknote, Check, CreditCard, EyeOff, Plus, QrCode, Undo2, UserRound, WalletCards } from "lucide-react";
import type { ReactNode } from "react";
import { Brand } from "@/components/layout/Brand";
import { serviceIcon } from "@/features/services/service-icons";
import { cn } from "@/lib/cn";

/*
 * The app's own screens, as live HTML, for the public page. Services and prices are the
 * Barbearia dos Crias table (caixa-back/src/shared/servicePresets.ts); the barbers, clients and
 * day's numbers are fictional, like the demonstration's.
 */

export const SERVICES = [
  { name: "Corte simples", price: "R$ 30", icon: "scissors" },
  { name: "Disfarçado na máquina", price: "R$ 50", icon: "scissors-line-dashed" },
  { name: "Disfarçado + navalhado", price: "R$ 50", icon: "scissors-line-dashed" },
  { name: "Barba modelada", price: "R$ 30", icon: "brush" },
  { name: "Pigmentação", price: "R$ 20", icon: "paintbrush" },
  { name: "Pé de cabelo", price: "R$ 20", icon: "ruler" },
  { name: "Reflexo alinhado", price: "R$ 80", icon: "palette" },
  { name: "Brancão platinado", price: "R$ 80", icon: "sparkles" },
  { name: "Vermelhão", price: "R$ 80", icon: "flame" },
];

export const PAYMENTS = [
  { key: "Pix", icon: QrCode, total: "R$ 210" },
  { key: "Dinheiro", icon: Banknote, total: "R$ 100" },
  { key: "Débito", icon: WalletCards, total: "R$ 50" },
  { key: "Crédito", icon: CreditCard, total: "R$ 80" },
];

/** time, services, payment, client (or none), total */
const DAY: readonly [string, string, string, string | null, string][] = [
  ["09:10", "Disfarçado na máquina", "Pix", "Caio", "R$ 50,00"],
  ["09:55", "Corte simples + Barba modelada", "Dinheiro", "João Pedro", "R$ 60,00"],
  ["10:40", "Reflexo alinhado", "Crédito", null, "R$ 80,00"],
  ["11:20", "Disfarçado + navalhado", "Pix", "Matheus", "R$ 50,00"],
  ["13:05", "Pé de cabelo + Pigmentação", "Dinheiro", "Enzo", "R$ 40,00"],
  ["14:30", "Disfarçado na máquina", "Débito", null, "R$ 50,00"],
  ["15:15", "Brancão platinado", "Pix", "Davi", "R$ 80,00"],
  ["16:00", "Corte simples", "Pix", "Vinícius", "R$ 30,00"],
];

/** A phone around a screen. */
export function Phone({ children, className, label }: { children: ReactNode; className?: string; label: string }) {
  return (
    <figure aria-label={label} className={cn("w-full max-w-[360px] rounded-[34px] border border-rule-strong bg-ink p-[9px] shadow-[var(--shadow-lg)]", className)}>
      <div className="overflow-hidden rounded-[26px] bg-bg text-ink">{children}</div>
    </figure>
  );
}

function AppBar() {
  return (
    <div className="flex items-center justify-between border-b border-rule bg-bg px-4 py-3">
      <Brand className="[&_.brand-word]:text-[14px] [&_svg]:h-6" />
      <span className="grid size-7 place-items-center rounded-full bg-ink text-[10px] font-[700] text-bg">RL</span>
    </div>
  );
}

function Row({ time, what, how, who, total, active }: { time: string; what: string; how: string; who: string | null; total: string; active?: boolean }) {
  return (
    <div className={cn("flex items-center gap-3 px-3 py-2.5", active && "bg-accent-soft")}>
      <span className="num w-10 shrink-0 text-[12px] font-[600] text-muted">{time}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-[600]">{what}</span>
        <span className="flex items-center gap-1 truncate text-[11.5px] text-muted">
          {how}
          {who && (
            <>
              <span aria-hidden>·</span>
              <UserRound className="size-3" aria-hidden />
              {who}
            </>
          )}
        </span>
      </span>
      <span className="num shrink-0 text-[13px] font-[650]">{total}</span>
    </div>
  );
}

/** "Hoje", as the barber sees it on the phone. */
export function TodayScreen({ rows = 4 }: { rows?: number }) {
  return (
    <div className="flex flex-col">
      <AppBar />
      <div className="flex flex-col gap-3 p-4">
        <div>
          <p className="text-[11.5px] text-muted">Hoje · Barbearia dos Crias</p>
          <p className="display text-[22px]">Sábado, 12 de dezembro</p>
        </div>
        <div className="flex flex-col gap-3 rounded-sm border border-rule bg-paper p-3">
          <div className="flex items-end justify-between">
            <div>
              <span className="block text-[11px] text-muted">Seu caixa hoje</span>
              <span className="display num block text-[38px] leading-none">R$ 440,00</span>
            </div>
            <span className="text-[11.5px] text-muted">8 atendimentos</span>
          </div>
          <span className="flex min-h-11 items-center justify-center gap-1.5 rounded-sm bg-accent text-[14px] font-[600] text-accent-ink">
            <Plus className="size-4" aria-hidden /> Lançar atendimento
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {PAYMENTS.map(({ key, icon: Icon, total }) => (
              <span key={key} className="rounded-sm bg-sunk px-2.5 py-1.5">
                <span className="flex items-center gap-1 text-[10.5px] text-muted">
                  <Icon className="size-3" aria-hidden /> {key}
                </span>
                <span className="num text-[13px] font-[650]">{total}</span>
              </span>
            ))}
          </div>
        </div>
        <div className="divide-y divide-rule overflow-hidden rounded-sm border border-rule bg-paper">
          {DAY.slice(-rows)
            .reverse()
            .map(([time, what, how, who, total]) => (
              <Row key={time} time={time} what={what} how={how} who={who} total={total} />
            ))}
        </div>
      </div>
    </div>
  );
}

/** The service grid of the launch sheet. `picked` names the services tapped. */
export function ServiceGrid({ picked = [], pulse, count = 6, className }: { picked?: string[]; pulse?: string | undefined; count?: number; className?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-1.5", className)}>
      {SERVICES.slice(0, count).map((s) => {
        const Icon = serviceIcon(s.icon);
        const on = picked.includes(s.name);
        return (
          <span
            key={s.name}
            className={cn(
              "relative flex min-h-[58px] flex-col justify-between rounded-sm border p-2 transition-colors duration-300",
              on ? "border-accent bg-accent-soft" : "border-rule bg-paper",
              pulse === s.name && "tap-ring",
            )}
          >
            <span className="flex items-start gap-1.5">
              <Icon className={cn("mt-0.5 size-3.5 shrink-0", on ? "text-accent-text" : "text-muted")} aria-hidden />
              <span className="text-[12px] leading-tight font-[600]">{s.name}</span>
            </span>
            <span className="num text-[11.5px] text-muted">{s.price},00</span>
            {on && <span className="absolute -top-1.5 -right-1 grid size-5 place-items-center rounded-full bg-accent text-[10px] font-[700] text-accent-ink">1</span>}
          </span>
        );
      })}
    </div>
  );
}

/** Payment row of the launch sheet. */
export function PaymentRow({ selected, pulse }: { selected?: string | null | undefined; pulse?: string | undefined }) {
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {PAYMENTS.map(({ key }) => (
        <span
          key={key}
          className={cn(
            "flex min-h-10 items-center justify-center rounded-sm border text-[11.5px] font-[600] transition-colors duration-300",
            selected === key ? "border-ink bg-ink text-bg" : "border-field bg-paper",
            pulse === key && "tap-ring",
          )}
        >
          {key}
        </span>
      ))}
    </div>
  );
}

export function SaveBar({ total, pulse, ready = true }: { total: string; pulse?: boolean | undefined; ready?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span>
        <span className="block text-[10.5px] text-muted">Total</span>
        <span className="display num block text-[22px] leading-none">{total}</span>
      </span>
      <span className={cn("flex min-h-10 min-w-24 items-center justify-center rounded-sm bg-accent px-4 text-[13px] font-[600] text-accent-ink", !ready && "opacity-50", pulse && "tap-ring")}>Salvar</span>
    </div>
  );
}

export function UndoToast({ text = "Lançado: R$ 80,00." }: { text?: string }) {
  return (
    <div className="flex items-center gap-2.5 rounded-sm border border-rule bg-paper py-2.5 pr-2.5 pl-3 shadow-[var(--shadow-lg)]">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-pos-soft text-pos">
        <Check className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-[600] text-pos">Feito</span>
        <span className="block text-[12.5px]">{text}</span>
      </span>
      <span className="inline-flex h-8 items-center gap-1 rounded-full border border-rule-strong px-2.5 text-[12px] font-[580]">
        <Undo2 className="size-3.5" aria-hidden /> Desfazer
      </span>
    </div>
  );
}

/** The app on a computer: the day's list beside the launch sheet, open. */
export function DesktopApp() {
  return (
    <figure aria-label="O app no computador: a lista do dia ao lado do lançamento aberto" className="overflow-hidden rounded-lg border border-rule-strong bg-paper shadow-[var(--shadow-lg)]">
      <div className="flex items-center gap-2 border-b border-rule bg-sunk px-4 py-2.5">
        <span className="flex gap-1.5" aria-hidden>
          <span className="size-2.5 rounded-full bg-rule-strong" />
          <span className="size-2.5 rounded-full bg-rule-strong" />
          <span className="size-2.5 rounded-full bg-rule-strong" />
        </span>
        <span className="mx-auto rounded-sm bg-paper px-10 py-1 text-[11.5px] text-faint">Barbearia dos Crias · Hoje</span>
      </div>
      <div className="grid md:grid-cols-[1.15fr_1fr]">
        <div className="flex flex-col gap-3 border-rule p-5 md:border-r">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-[12px] text-muted">Hoje · Barbearia dos Crias</p>
              <p className="display text-[26px]">Sábado, 12 de dezembro</p>
            </div>
            <div className="text-right">
              <span className="block text-[11px] text-muted">Seu caixa hoje</span>
              <span className="display num block text-[34px] leading-none">R$ 440,00</span>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {PAYMENTS.map(({ key, icon: Icon, total }) => (
              <span key={key} className="rounded-sm bg-sunk px-3 py-2">
                <span className="flex items-center gap-1 text-[11px] text-muted">
                  <Icon className="size-3" aria-hidden /> {key}
                </span>
                <span className="num text-[14px] font-[650]">{total}</span>
              </span>
            ))}
          </div>
          <div className="divide-y divide-rule overflow-hidden rounded-sm border border-rule bg-bg">
            {DAY.map(([time, what, how, who, total], i) => (
              <Row key={time} time={time} what={what} how={how} who={who} total={total} active={i === 6} />
            ))}
          </div>
        </div>
        <div className="hidden flex-col gap-3 bg-bg p-5 md:flex">
          <div className="flex items-center justify-between">
            <p className="display text-[18px]">Editar atendimento</p>
            <span className="text-[12px] text-muted">15:15</span>
          </div>
          <ServiceGrid picked={["Brancão platinado"]} count={9} className="grid-cols-3" />
          <div className="flex items-center justify-between rounded-sm border border-rule bg-paper px-3 py-2 text-[12.5px]">
            <span className="font-[600]">Brancão platinado</span>
            <span className="num rounded-sm border border-field px-2 py-1">R$ 80,00</span>
          </div>
          <div className="rounded-sm border border-field bg-paper px-3 py-2 text-[12.5px]">
            <span className="block text-[10.5px] text-muted">Cliente</span>
            Davi
          </div>
          <div className="mt-auto flex flex-col gap-2.5 border-t border-rule pt-3">
            <PaymentRow selected="Pix" />
            <SaveBar total="R$ 80,00" />
          </div>
        </div>
      </div>
    </figure>
  );
}

/** One partner's screen beside the other's: each sees only their own numbers. */
export function PartnerCard({ name, other, month, clients }: { name: string; other: string; month: string; clients: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-sm border border-rule bg-paper p-5 text-ink">
      <span className="flex items-center gap-2 text-[14px] font-[620]">
        <span className="grid size-8 place-items-center rounded-full bg-sunk">
          <UserRound className="size-4 text-muted" aria-hidden />
        </span>
        Tela do {name}
      </span>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[13.5px] text-muted">Meu mês</span>
        <span className="display num text-[28px] leading-none">{month}</span>
      </div>
      <div className="flex items-baseline justify-between gap-3 text-[13.5px]">
        <span className="text-muted">Meus clientes</span>
        <span className="num font-[620]">{clients}</span>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-rule pt-3 text-[13.5px]">
        <span className="text-muted">Caixa do {other}</span>
        <span className="flex items-center gap-1.5 text-faint">
          <EyeOff className="size-4" aria-hidden /> não aparece
        </span>
      </div>
    </div>
  );
}
