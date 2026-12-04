import { AlertCircle, ArrowLeft, CircleCheck, MailCheck } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { APP_NAME, Brand } from "@/components/layout/Brand";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { cn } from "@/lib/cn";
import { useTheme } from "@/lib/theme";

/**
 * Frame of the signed-out screens (entrar, criar conta, senha, links do
 * e-mail, convite): the brand on top and one centered card, sized for a phone.
 */
export function AuthShell({ eyebrow, title, children }: { eyebrow?: ReactNode; title: ReactNode; children?: ReactNode }) {
  useTheme();
  return (
    <div className="flex min-h-dvh flex-col bg-bg text-ink">
      <header className="flex items-center justify-between px-4 pt-[max(16px,env(safe-area-inset-top))] sm:px-8">
        <Link to="/" aria-label={`${APP_NAME} — início`} className="rounded-sm">
          <Brand />
        </Link>
        <ThemeToggle className="size-12" />
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="w-full max-w-[440px]">
          <div className="rounded-sm border border-rule bg-paper px-5 py-7 text-ink shadow-[var(--shadow-lg)] sm:px-8 sm:py-9">
            <Link to="/" className="group mb-6 inline-flex min-h-12 w-fit items-center gap-1.5 text-[14px] font-[540] text-muted transition-colors hover:text-accent-text">
              <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-0.5" aria-hidden />
              Voltar para o início
            </Link>
            {eyebrow && <p className="label mb-2 font-[600] text-accent-text">{eyebrow}</p>}
            <h1 className="display text-[32px]">{title}</h1>
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}

export type NoticeTone = "error" | "warn" | "ok" | "mail";

const NOTICE = {
  error: { icon: AlertCircle, className: "bg-late-soft text-late", role: "alert" },
  warn: { icon: AlertCircle, className: "bg-warn-soft text-warn", role: "status" },
  ok: { icon: CircleCheck, className: "bg-paid-soft text-paid", role: "status" },
  mail: { icon: MailCheck, className: "bg-shared-soft text-shared-text", role: "status" },
} satisfies Record<NoticeTone, { icon: unknown; className: string; role: string }>;

/** Message box of the signed-out screens. */
export function AuthNotice({ tone = "error", className, children }: { tone?: NoticeTone; className?: string; children: ReactNode }) {
  const n = NOTICE[tone];
  return (
    <div role={n.role} className={cn("mt-6 flex items-start gap-2 rounded-md px-3 py-2.5 text-sm", n.className, className)}>
      <n.icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Small link line under a form ("Já tem conta? Entrar"). */
export function AuthFooter({ children }: { children: ReactNode }) {
  return <p className="mt-8 text-[13.5px] text-muted">{children}</p>;
}

export const authLink = "font-[600] text-accent-text underline-offset-2 hover:underline";
