import { useId } from "react";
import { cn } from "@/lib/cn";

/** Product name (decision of 2026-11-28): landing, header, PWA, bot and e-mails. */
export const APP_NAME = "Barbearia dos Crias";

/**
 * The barber pole: a rounded glass with red and blue stripes between two caps.
 * The glass and its stripes are the same in both themes (--pole-*); only the
 * outline and the caps follow the theme (--ink). Height comes from className (h-8 by default).
 */
export function BrandMark({ className }: { className?: string }) {
  const id = useId();
  const size = cn(!/(^|\s)h-/.test(className ?? "") && "h-8", "w-auto shrink-0", className);
  return (
    <svg viewBox="0 0 20 48" className={size} aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={`${id}-glass`}>
          <rect x="4" y="7" width="12" height="34" rx="2" />
        </clipPath>
        <pattern id={`${id}-stripes`} width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)">
          <rect width="12" height="12" fill="var(--pole-glass)" />
          <rect width="12" height="3" fill="var(--pole-red)" />
          <rect y="6" width="12" height="3" fill="var(--pole-blue)" />
        </pattern>
      </defs>
      <rect x="4" y="7" width="12" height="34" fill={`url(#${id}-stripes)`} clipPath={`url(#${id}-glass)`} />
      <rect x="4" y="7" width="12" height="34" rx="2" fill="none" stroke="var(--ink)" strokeWidth="1.5" />
      <rect x="2.5" y="2" width="15" height="5" rx="2.5" fill="var(--ink)" />
      <rect x="2.5" y="41" width="15" height="5" rx="2.5" fill="var(--ink)" />
    </svg>
  );
}

/** The name in the condensed display face (.brand-word in index.css), like a shop sign. */
export function BrandWord({ className }: { className?: string }) {
  return <span className={cn("brand-word", className)}>{APP_NAME}</span>;
}

/** Wordmark: pole + name. */
export function Brand({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2", className)}>
      <BrandMark />
      <BrandWord className="truncate text-[19px]" />
    </span>
  );
}
