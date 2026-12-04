import { Plus, Scissors } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/States";
import { NoShop } from "@/features/shop/NoShop";
import { formatBRL } from "@/lib/money";

const TODAY = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "long" });

/**
 * Hoje: the main screen. Stage 2 fills it (launch an appointment, the day's
 * list, the total and the closing by payment method). In stage 1 it shows
 * the frame with nothing recorded yet.
 */
export function TodayPage() {
  const { user } = useAuth();
  const [today] = useState(() => TODAY.format(new Date()));
  if (!user?.shop) return <NoShop />;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="label">{user.shop.name}</p>
          <h1 className="display text-[34px] first-letter:uppercase">{today}</h1>
        </div>
        <p className="num text-right">
          <span className="block text-[13px] text-muted">Total do dia</span>
          <span className="display text-[40px] leading-none">{formatBRL(0, { reveal: true })}</span>
        </p>
      </div>
      <Button size="lg" className="w-full justify-center" disabled>
        <Plus className="size-5" aria-hidden /> Lançar atendimento
      </Button>
      <EmptyState icon={Scissors} title="Nenhum atendimento hoje" description="O lançamento de atendimentos chega em breve. Por enquanto, convide seu sócio em Configurações." />
    </div>
  );
}
