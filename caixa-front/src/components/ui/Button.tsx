import { Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { ripple } from "@/lib/ripple";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-accent text-accent-ink hover:bg-accent-hover active:bg-accent-active",
  accent: "bg-ink text-paper hover:opacity-90 active:translate-y-px",
  secondary: "border border-field bg-paper text-ink hover:bg-sunk",
  ghost: "text-muted hover:text-ink hover:bg-sunk",
  danger: "bg-danger text-paper hover:brightness-110",
  "danger-ghost": "text-danger hover:bg-danger-soft",
};

export type ButtonVariant = "primary" | "accent" | "secondary" | "ghost" | "danger" | "danger-ghost";
export type ButtonSize = "sm" | "md" | "lg" | "icon" | "icon-sm";
export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize; loading?: boolean };

/** Touch targets are 48 px or more on the phone (wet hands, in a hurry); `sm` only for dense desktop lists. */
const SIZES: Record<ButtonSize, string> = {
  sm: "h-10 px-3 text-[13.5px] gap-1.5 rounded-sm",
  md: "h-12 px-4 text-[15px] gap-2 rounded-sm",
  lg: "h-14 px-5 text-[16px] gap-2 rounded-sm",
  icon: "h-12 w-12 justify-center rounded-sm",
  "icon-sm": "h-10 w-10 justify-center rounded-sm",
};

export function Button({ variant = "primary", size = "md", loading = false, className, children, disabled, type = "button", onPointerDown, ...props }: ButtonProps) {
  return (
    <button
      onPointerDown={(e) => {
        ripple(e);
        onPointerDown?.(e);
      }}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "relative inline-flex shrink-0 items-center overflow-hidden font-[560] whitespace-nowrap select-none",
        "transition-[background-color,border-color,color,transform,filter,box-shadow] duration-200 ease-out-soft active:scale-[0.97]",
        "focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_var(--focus-ring)]",
        "disabled:cursor-not-allowed disabled:opacity-50",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
