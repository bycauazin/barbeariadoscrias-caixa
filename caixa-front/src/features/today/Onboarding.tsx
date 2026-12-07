import { Check, ChevronRight, X } from "lucide-react";
import { Link } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { isStandalone } from "@/lib/pwa";
import { useApi } from "@/lib/use-api";
import type { Onboarding as OnboardingStatus, PublicUser } from "@/types/api";

/**
 * "Primeiros passos" on Hoje: services, invite the partner, Telegram, first
 * appointment, first fixed bill, plus installing the app on the phone (checked
 * here: done when opened from the home screen). Goes away when everything is
 * done or when the user closes it (saved in the account: it does not come back).
 */
export function Onboarding() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const { data } = useApi<OnboardingStatus>(user?.shop && !user.onboardingCompletedAt ? "/onboarding" : null);
  if (!data?.show) return null;
  const steps = [...data.steps, { id: "install", title: "Instalar o app no celular", done: isStandalone(), to: "/configuracoes/instalar" }];
  const done = steps.filter((s) => s.done).length;

  async function dismiss() {
    try {
      const res = await api<{ user: PublicUser }>("/me", { method: "PATCH", body: { onboardingCompleted: true } });
      setUser(res.data.user);
    } catch (error) {
      toast.error((error as Error).message);
    }
  }

  return (
    <section className="sheet flex flex-col gap-3 p-4 sm:p-5" aria-labelledby="onboarding-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="onboarding-title" className="text-[16px] font-[640]">
            Primeiros passos
          </h2>
          <p className="text-[13px] text-muted">
            {done} de {steps.length} feitos
          </p>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={dismiss} aria-label="Fechar primeiros passos">
          <X className="size-4" aria-hidden />
        </Button>
      </div>
      <div className="h-1.5 rounded-full bg-sunk" aria-hidden>
        <div className="h-1.5 rounded-full bg-accent" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>
      <ul className="flex flex-col">
        {steps.map((s) => (
          <li key={s.id}>
            <Link to={s.to} className={cn("flex min-h-12 items-center gap-3 rounded-sm px-1 text-[14.5px] transition-colors hover:bg-sunk/60", s.done && "text-muted")}>
              <span className={cn("grid size-6 shrink-0 place-items-center rounded-full border", s.done ? "border-pos bg-pos text-paper" : "border-field")}>
                {s.done && <Check className="size-3.5" aria-hidden />}
              </span>
              <span className={cn("flex-1", s.done && "line-through")}>{s.title}</span>
              {!s.done && <ChevronRight className="size-4 text-faint" aria-hidden />}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
