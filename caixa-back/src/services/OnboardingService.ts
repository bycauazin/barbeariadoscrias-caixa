import OnboardingDao from "../daos/OnboardingDao.ts";
import type { MemberScope } from "../shared/scope.ts";

export type OnboardingStep = { id: "services" | "partner" | "telegram" | "appointment" | "fixedBill"; title: string; done: boolean; to: string };

/**
 * "Primeiros passos": the checklist shown on Hoje until every step is done or
 * the user closes it (PATCH /me { onboardingCompleted: true }).
 */
class OnboardingService {
  async status(scope: MemberScope, completedAt: Date | null) {
    const f = await OnboardingDao.facts(scope);
    const steps: OnboardingStep[] = [
      { id: "services", title: "Cadastrar os serviços da barbearia", done: f.services > 0, to: "/configuracoes/servicos" },
      { id: "partner", title: "Convidar o sócio", done: f.partners > 1 || f.invites > 0, to: "/configuracoes/barbearia" },
      { id: "telegram", title: "Ligar o Telegram", done: f.telegram > 0, to: "/configuracoes/telegram" },
      { id: "appointment", title: "Lançar o primeiro atendimento", done: f.appointments > 0, to: "/hoje" },
      { id: "fixedBill", title: "Cadastrar a primeira conta fixa", done: f.fixedBills > 0, to: "/configuracoes/contas-fixas" },
    ];
    const done = steps.filter((s) => s.done).length;
    return { steps, done, total: steps.length, dismissed: completedAt !== null, show: completedAt === null && done < steps.length };
  }
}

export default new OnboardingService();
