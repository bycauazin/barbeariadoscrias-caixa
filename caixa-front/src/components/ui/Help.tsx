import { CircleHelp } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

/**
 * "?" beside a title. The explanation stays closed so the screen stays short
 * (mobile first); one tap opens it, another closes it.
 */
export function HelpButton({ open, onClick, about }: { open: boolean; onClick: () => void; about: ReactNode }) {
  const name = typeof about === "string" ? about : "isto";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-label={open ? `Fechar explicação de ${name}` : `O que é ${name}?`}
      className={cn("grid size-7 shrink-0 place-items-center rounded-full transition-colors hover:bg-sunk", open ? "text-accent" : "text-faint hover:text-accent")}
    >
      <CircleHelp className="size-[17px]" aria-hidden />
    </button>
  );
}

export function HelpPanel({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("rounded-sm bg-sunk px-3 py-2 text-[13px] leading-snug font-[450] tracking-normal text-ink-2 animate-[fade-up_160ms_ease-out]", className)}>{children}</p>;
}

/**
 * A "?" that stands on its own (no title to hang from): the explanation opens
 * in a small balloon under it and closes on a second tap, outside or Esc.
 * Only spans inside, so it fits in a line of text or a label.
 */
export function HelpTip({ about, children, align = "start", className }: { about: string; children: ReactNode; align?: "start" | "end"; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <span ref={ref} className={cn("relative inline-flex align-middle", className)}>
      <HelpButton open={open} onClick={() => setOpen((v) => !v)} about={about} />
      {open && (
        <span
          role="note"
          className={cn(
            "absolute top-full z-40 mt-1 block w-[min(300px,calc(100vw-32px))] rounded-sm border border-rule bg-paper px-3 py-2.5 text-left text-[13.5px] leading-snug font-[450] tracking-normal normal-case text-ink-2 shadow-[0_18px_40px_-18px_rgba(0,0,0,.45)] animate-[fade-up_160ms_ease-out]",
            align === "end" ? "right-0" : "left-0",
          )}
        >
          {children}
        </span>
      )}
    </span>
  );
}
