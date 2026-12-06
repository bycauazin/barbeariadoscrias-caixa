import { Banknote, Check, CreditCard, QrCode, Undo2, WalletCards } from "lucide-react";
import { serviceIcon } from "@/features/services/service-icons";
import { cn } from "@/lib/cn";

/*
 * The app's own screens, as live HTML, for the public page. Services and prices are the
 * Barbearia dos Crias table (caixa-back/src/shared/servicePresets.ts); the barbers and numbers are
 * fictional, like the demonstration's.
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
              "relative flex min-h-[58px] flex-col justify-between border p-2 transition-colors duration-300",
              on ? "border-accent bg-accent-soft" : "border-rule bg-paper",
              pulse === s.name && "tap-ring",
            )}
          >
            <span className="flex items-start gap-1.5">
              <Icon className={cn("mt-0.5 size-3.5 shrink-0", on ? "text-accent-text" : "text-muted")} aria-hidden />
              <span className="text-[12px] leading-tight font-[600]">{s.name}</span>
            </span>
            <span className="num text-[11.5px] text-muted">{s.price},00</span>
            {on && <span className="absolute -top-1.5 -right-1 grid size-5 place-items-center bg-accent text-[10px] font-[700] text-accent-ink">1</span>}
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
            "flex min-h-10 items-center justify-center border text-[11.5px] font-[600] transition-colors duration-300",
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
      <span className={cn("flex min-h-10 min-w-24 items-center justify-center bg-accent px-4 text-[13px] font-[600] text-accent-ink", !ready && "opacity-50", pulse && "tap-ring")}>Salvar</span>
    </div>
  );
}

export function UndoToast({ text = "Lançado: R$ 80,00." }: { text?: string }) {
  return (
    <div className="flex items-center gap-2.5 border border-rule bg-paper py-2.5 pr-2.5 pl-3 shadow-[var(--shadow-lg)]">
      <span className="grid size-7 shrink-0 place-items-center bg-pos-soft text-pos">
        <Check className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-[600] text-pos">Feito</span>
        <span className="block text-[12.5px]">{text}</span>
      </span>
      <span className="inline-flex h-8 items-center gap-1 border border-rule-strong px-2.5 text-[12px] font-[580]">
        <Undo2 className="size-3.5" aria-hidden /> Desfazer
      </span>
    </div>
  );
}
