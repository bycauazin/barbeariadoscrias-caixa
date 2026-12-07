import { ChevronLeft, ChevronRight, Plus, Scissors, UserRound } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/States";
import { NoShop } from "@/features/shop/NoShop";
import { cn } from "@/lib/cn";
import { formatBRL } from "@/lib/money";
import { PAYMENT_METHODS, appointmentPayment } from "@/lib/payments";
import { useApi } from "@/lib/use-api";
import type { Appointment, AppointmentDay } from "@/types/api";
import { AppointmentSheet } from "./AppointmentSheet";
import { Onboarding } from "./Onboarding";

const DAY = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
const civil = (date: string) => new Date(`${date}T12:00:00Z`);
const shift = (date: string, days: number) => {
  const d = civil(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/**
 * Hoje: the main screen. The big "Lançar atendimento", the day's total, the
 * closing by payment method (to check against the drawer and the account)
 * and the day's list in time order. Yesterday and earlier days through the
 * arrows (?dia=YYYY-MM-DD). Only the barber's own numbers: the API filters
 * by the session's user.
 */
export function TodayPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const requested = params.get("dia") ?? undefined;
  const { data, error, reload } = useApi<AppointmentDay>(user?.shop ? "/appointments" : null, { date: requested });
  const [sheet, setSheet] = useState<{ appointment?: Appointment } | null>(null);
  if (!user?.shop) return <NoShop />;

  const date = data?.date ?? requested;
  const today = data?.today;
  const isToday = Boolean(date && date === today);
  const go = (next: string) => setParams(next === today ? {} : { dia: next }, { replace: true });
  const closing = data?.closing;

  return (
    <div className="flex flex-col gap-5">
      {/* Day and total */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="label truncate">{isToday ? `Hoje · ${user.shop.name}` : user.shop.name}</p>
            <h1 className="display text-[30px] first-letter:uppercase sm:text-[34px]">{date ? DAY.format(civil(date)) : " "}</h1>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {!isToday && today && (
              <Button variant="secondary" size="sm" onClick={() => go(today)} className="h-12">
                Hoje
              </Button>
            )}
            <Button variant="ghost" size="icon" onClick={() => date && go(shift(date, -1))} aria-label="Dia anterior" disabled={!date}>
              <ChevronLeft className="size-5" aria-hidden />
            </Button>
            <Button variant="ghost" size="icon" onClick={() => date && go(shift(date, 1))} aria-label="Próximo dia" disabled={!date || isToday}>
              <ChevronRight className="size-5" aria-hidden />
            </Button>
          </div>
        </div>

        <div className="sheet flex flex-col gap-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
            <div className="min-w-0">
              <span className="label block">{isToday ? "Seu caixa hoje" : "Seu caixa no dia"}</span>
              <span className="display num block text-[48px] leading-none whitespace-nowrap sm:text-[56px]">{closing ? formatBRL(closing.totalCents) : "—"}</span>
            </div>
            <span className="pb-1 text-[14px] text-muted">
              {closing ? `${closing.count} ${closing.count === 1 ? "atendimento" : "atendimentos"}` : ""}
              {closing && closing.courtesyCount > 0 ? ` · ${closing.courtesyCount} ${closing.courtesyCount === 1 ? "cortesia" : "cortesias"}` : ""}
            </span>
          </div>
          <Button data-tour="launch" size="lg" className="w-full justify-center text-[17px]" onClick={() => setSheet({})} disabled={!data}>
            <Plus className="size-5" aria-hidden /> Lançar atendimento
          </Button>
          {/* Closing by payment method */}
          <dl data-tour="closing" className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Fechamento por forma de pagamento">
            {PAYMENT_METHODS.map(({ key, label, icon: Icon }) => {
              const slot = closing?.byPayment.find((p) => p.method === key);
              return (
                <div key={key} className={cn("flex flex-col gap-0.5 rounded-sm bg-sunk px-3 py-2.5", !slot?.count && "opacity-70")}>
                  <dt className="flex items-center gap-1.5 text-[12.5px] text-muted">
                    <Icon className="size-3.5" aria-hidden /> {label}
                  </dt>
                  <dd className="num text-[16px] font-[620]">{slot ? formatBRL(slot.totalCents) : "—"}</dd>
                </div>
              );
            })}
          </dl>
        </div>
      </div>

      {isToday && <Onboarding />}

      {/* The day's list */}
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? ( // loading (the first answer has not come yet)
        <Skeleton className="h-48" />
      ) : data.appointments.length === 0 ? (
        <EmptyState
          icon={Scissors}
          title={isToday ? "Nenhum atendimento ainda hoje" : "Nenhum atendimento neste dia"}
          description={isToday ? "Toque em “Lançar atendimento”: serviço, pagamento e Salvar." : "Esqueceu de lançar algum? Lance e mude a data em “Hora, data ou observação”."}
          action={
            <Link to="/configuracoes/servicos" className="text-[14px] font-[560] text-accent-text underline-offset-4 hover:underline">
              Ver a lista de serviços
            </Link>
          }
        />
      ) : (
        <section aria-labelledby="day-list" className="flex flex-col gap-2">
          <h2 id="day-list" className="label">
            Atendimentos do dia
          </h2>
          <ul className="sheet divide-y divide-rule">
            {data.appointments.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => setSheet({ appointment: a })}
                  className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-sunk/60 sm:px-5"
                >
                  <span className="num w-12 shrink-0 text-[14px] font-[600] text-muted">{a.time}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-[580]">{a.items.map((i) => i.name).join(" + ")}</span>
                    <span className="flex items-center gap-1.5 truncate text-[13px] text-muted">
                      {appointmentPayment(a)}
                      {a.edited && <span className="text-faint">· editado</span>}
                      {a.client && (
                        <>
                          <span aria-hidden>·</span>
                          <UserRound className="size-3.5 shrink-0" aria-hidden /> {a.client.name}
                        </>
                      )}
                    </span>
                  </span>
                  <span className={cn("num shrink-0 text-[16px] font-[620]", a.courtesy && "text-muted")}>{a.courtesy ? "R$ 0" : formatBRL(a.totalCents)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {sheet && date && today && (
        <AppointmentSheet
          appointment={sheet.appointment}
          date={date}
          today={today}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null);
            reload();
          }}
        />
      )}
    </div>
  );
}
