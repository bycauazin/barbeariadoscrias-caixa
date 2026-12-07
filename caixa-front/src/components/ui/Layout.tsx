import type { LucideIcon } from "lucide-react";
import { type HTMLAttributes, type ReactNode, useState } from "react";
import { cn } from "@/lib/cn";
import { HelpButton, HelpPanel } from "./Help";

/**
 * Page title + optional actions. The explanation (`description`) stays behind
 * a "?" beside the title, so pages open with no subtitle text.
 */
export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: ReactNode; title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  const [showHelp, setShowHelp] = useState(false);
  return (
    <header className="flex flex-col gap-3 pb-1">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow && <p className="label mb-0.5 font-[600] text-brand!">{eyebrow}</p>}
          <h1 className="flex items-center gap-1.5 text-[22px] font-[640] tracking-[-0.02em] md:text-[26px]">
            {title}
            {description && <HelpButton open={showHelp} onClick={() => setShowHelp((v) => !v)} about={title} />}
          </h1>
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </div>
      {description && showHelp && <HelpPanel className="max-w-xl">{description}</HelpPanel>}
    </header>
  );
}

export function Card({ className, children, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <section className={cn("sheet overflow-hidden", className)} {...props}>
      {children}
    </section>
  );
}

/** Card title + actions. Like PageHeader, the explanation (`description`) waits behind a "?". */
export function CardHeader({
  title,
  description,
  actions,
  icon: Icon,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** Optional: a small icon in a square before the title. */
  icon?: LucideIcon;
  className?: string;
}) {
  const [showHelp, setShowHelp] = useState(false);
  return (
    <div className={cn("flex flex-col gap-3 border-b border-rule px-5 py-4", className)}>
    <div className="flex items-start justify-between gap-4">
      <div className="flex min-w-0 items-start gap-3">
        {Icon && (
          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-sunk text-ink" aria-hidden>
            <Icon className="size-4" />
          </span>
        )}
        <div className="min-w-0">
          <h2 className={cn("flex items-center gap-1 text-[15px] font-[620]", Icon ? "min-h-8" : "min-h-7")}>
            {title}
            {description && <HelpButton open={showHelp} onClick={() => setShowHelp((v) => !v)} about={title} />}
          </h2>
        </div>
      </div>
      {actions}
    </div>
      {description && showHelp && <HelpPanel>{description}</HelpPanel>}
    </div>
  );
}

export type BadgeTone = "neutral" | "accent" | "positive" | "negative" | "warning";

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: "text-muted bg-sunk",
  accent: "text-accent bg-accent-soft",
  positive: "text-paid bg-paid-soft",
  negative: "text-late bg-late-soft",
  warning: "text-warn bg-warn-soft",
};

export function Badge({ tone = "neutral", className, children }: { tone?: BadgeTone; className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-[600] whitespace-nowrap", BADGE_TONES[tone], className)}>
      {children}
    </span>
  );
}

/** Key figure. */
export function Stat({
  label,
  value,
  hint,
  tone,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "positive" | "negative" | undefined;
  className?: string;
}) {
  return (
    <div className={cn("sheet flex flex-col gap-2 px-5 py-4", className)}>
      <p className="label">{label}</p>
      <p className={cn("display text-[26px]", tone === "positive" && "text-paid", tone === "negative" && "text-late")}>{value}</p>
      {hint && <p className="text-[13px] text-muted">{hint}</p>}
    </div>
  );
}
