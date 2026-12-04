import type { ChangeEvent, InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { digitsToCents, formatCentsInput } from "@/lib/money";
import { controlClass } from "./Field";

/**
 * Controlled BRL input. `value` and `onChange` work with integer cents.
 * Digits fill from the right (0,01 → 0,12 → 1,23). When `allowNegative`
 * is set, typing "-" or using the ± button flips the sign.
 */
export type MoneyInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  value?: number;
  onChange: (cents: number) => void;
  allowNegative?: boolean;
};

export function MoneyInput({ value = 0, onChange, allowNegative = false, className, id, ...props }: MoneyInputProps) {
  const negative = value < 0;

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const raw = event.target.value;
    let cents = digitsToCents(raw);
    let isNegative = negative;
    if (allowNegative && raw.includes("-")) isNegative = !negative;
    if (!allowNegative) isNegative = false;
    onChange(isNegative && cents !== 0 ? -cents : cents);
  }

  return (
    <div className={cn("relative flex items-center", className)}>
      <span className="pointer-events-none absolute left-3 text-sm text-subtle" aria-hidden>
        {negative ? "−R$" : "R$"}
      </span>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        className={cn(controlClass, "num text-right", negative ? "pl-12 text-negative" : "pl-10", allowNegative && "pr-11")}
        value={formatCentsInput(value)}
        onChange={handleChange}
        onFocus={(e) => requestAnimationFrame(() => e.target.setSelectionRange(e.target.value.length, e.target.value.length))}
        {...props}
      />
      {allowNegative && (
        <button
          type="button"
          onClick={() => onChange(-value)}
          className="absolute right-1 h-8 w-9 rounded-xs text-sm text-muted hover:bg-surface-hover hover:text-fg"
          aria-label={negative ? "Tornar valor positivo" : "Tornar valor negativo"}
          title="Inverter sinal"
        >
          ±
        </button>
      )}
    </div>
  );
}
