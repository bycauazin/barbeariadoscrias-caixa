import { type LucideIcon, Compass, HandCoins, History, ListChecks, MessageCircle, Pencil, Plus, Smartphone } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Layout";
import { useToast } from "@/components/ui/Toast";
import { PepperIcon } from "@/features/pimenta/PepperIcon";
import { api } from "@/lib/api";
import type { PublicUser } from "@/types/api";
import { InstallSteps } from "./install-steps";
import { useTour } from "./Tour";

function Card({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <div className="sheet flex gap-3.5 px-5 py-4">
      <span className="grid size-9 shrink-0 place-items-center rounded-sm bg-accent-soft text-accent-text" aria-hidden>
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0 text-[14.5px] leading-relaxed text-ink-2 [&_strong]:font-[600] [&_strong]:text-ink">
        <p className="mb-0.5 text-[15.5px] font-[620] text-ink">{title}</p>
        {children}
      </div>
    </div>
  );
}

const SETUP: readonly [string, string, string][] = [
  ["Serviços", "O que vocês fazem e o preço de cada um. Mudar o preço não muda o que já foi lançado.", "/configuracoes/servicos"],
  ["Contas fixas", "Aluguel, luz, internet: o que se repete todo mês e é dos sócios.", "/configuracoes/contas-fixas"],
  ["Barbearia e sócios", "Nome, cidade e o convite para o seu sócio.", "/configuracoes/barbearia"],
  ["Telegram", "Ligue o seu chat para lançar por mensagem.", "/configuracoes/telegram"],
  ["Histórico", "Tudo o que foi lançado, editado ou excluído. Dá para desfazer.", "/configuracoes/historico"],
];

/** "Como usar": the everyday buttons, the set-up and installing on the phone. */
export function HelpPage() {
  const { user, setUser } = useAuth();
  const { start } = useTour();
  const toast = useToast();
  const navigate = useNavigate();
  const [reopening, setReopening] = useState(false);

  async function reopenGuide() {
    setReopening(true);
    try {
      const res = await api<{ user: PublicUser }>("/me", { method: "PATCH", body: { onboardingCompleted: false } });
      setUser(res.data.user);
      navigate("/hoje");
    } catch (error) {
      toast.error((error as Error).message);
      setReopening(false);
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-7">
      <PageHeader
        eyebrow="Como usar"
        title="Seu caixa, sem caderno"
        description="Cada barbeiro lança o que fez. O app soma o dia, divide as contas da barbearia entre os sócios e mostra seus números."
        actions={
          <>
            <Button variant="secondary" onClick={start}>
              <Compass className="size-4" aria-hidden /> Fazer o tour
            </Button>
            {user?.onboardingCompletedAt && (
              <Button variant="secondary" onClick={reopenGuide} loading={reopening}>
                <ListChecks className="size-4" aria-hidden /> Primeiros passos
              </Button>
            )}
          </>
        }
      />

      <section className="flex flex-col gap-3">
        <h2 className="label">No dia a dia (tela Hoje)</h2>
        <Card icon={Plus} title="Lançar atendimento">
          Toque no serviço, na <strong>forma de pagamento</strong> e em <strong>Salvar</strong>. Fez mais de um serviço? Toque em todos. O cliente, a hora e a observação
          são opcionais. Cliente novo? Cadastre ali mesmo, com <strong>Como lembrar</strong> (da rua 10, irmão do Ian) e o WhatsApp, se tiver. Pagou parte em Pix e parte em dinheiro? Use <strong>Dividir</strong>. Não cobrou? Marque <strong>Cortesia</strong>.
        </Card>
        <Card icon={Pencil} title="Errou? Toque no atendimento">
          Abre do jeito que foi lançado: mude e salve, ou exclua. Esqueceu de lançar ontem? Lance e mude a data em <strong>Hora, data ou observação</strong>. O total e o fechamento do dia acompanham.
        </Card>
        <Card icon={MessageCircle} title="Pelo Telegram">
          Mande <strong>“degradê 45 pix”</strong> para o bot. Ele mostra o que entendeu e você toca em <strong>Salvar</strong>. Liga em Configurações → Telegram (menu da sua conta, no canto de cima).
        </Card>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="label">Fiado (Livro da Pimenta)</h2>
        <Card icon={PepperIcon} title="Pagou só uma parte, ou nada">
          Ao lançar, toque em <strong>Fiado</strong> e diga quanto ele pagou agora (<strong>Nada</strong>, <strong>Metade</strong> ou o valor). Escreva o nome do
          cliente: o resto vai para o <strong>Livro da Pimenta</strong>. Só entra no seu caixa o que ele pagou.
        </Card>
        <Card icon={HandCoins} title="Quando ele pagar">
          Abra o Livro da Pimenta (em <strong>Resumo</strong> ou em Hoje), toque no cliente e em <strong>Recebi</strong>. O dinheiro entra no caixa do dia em que
          ele pagou. Fiado antigo, de antes do app? <strong>Anotar fiado</strong>. Só você vê o seu livro.
        </Card>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="label">Contas da barbearia</h2>
        <Card icon={HandCoins} title="O que é dos sócios">
          Use <strong>Lançar despesa</strong> (produto, conserto) ou <strong>Eu paguei</strong> numa conta fixa do mês. O app divide e mostra quem deve quanto. A
          conta não veio? Abra e toque em <strong>Não houve este mês</strong>. Acertaram a diferença? <strong>Registrar acerto</strong>.
        </Card>
        <Card icon={History} title="Nada some sem deixar rastro">
          Tudo vai para o <strong>Histórico</strong>, com quem fez. Quem fez pode desfazer. O que é das contas aparece no <strong>Mural</strong> para os dois sócios.
        </Card>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="label">De vez em quando (Configurações, no menu da sua conta)</h2>
        <div className="sheet overflow-hidden">
          <ul className="divide-y divide-rule">
            {SETUP.map(([name, what, to]) => (
              <li key={name} className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:gap-4">
                <Link to={to} className="min-h-6 shrink-0 font-[600] text-accent-text hover:underline sm:w-40">
                  {name}
                </Link>
                <span className="text-[14px] text-ink-2">{what}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="flex flex-col gap-3" id="instalar">
        <h2 className="label">Instalar no celular</h2>
        <div className="sheet flex flex-col gap-5 px-5 py-4">
          <p className="flex items-center gap-2 text-[15.5px] font-[620]">
            <Smartphone className="size-[18px] text-accent-text" aria-hidden /> Abre em tela cheia, como um aplicativo. Não precisa de loja.
          </p>
          <div className="grid gap-6 sm:grid-cols-2">
            {(
              [
                ["iPhone", "ios"],
                ["Android", "android"],
              ] as const
            ).map(([label, key]) => (
              <div key={key}>
                <p className="mb-2 text-[12.5px] font-[600] text-muted">{label}</p>
                <InstallSteps where={key} compact />
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
