import { ArrowRight, Check, EyeOff, Lock, Send, UserRound } from "lucide-react";
import { Link } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { APP_NAME, Brand } from "@/components/layout/Brand";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { DemoButton } from "@/components/ui/DemoButton";
import { cn } from "@/lib/cn";
import { useTheme } from "@/lib/theme";

/*
 * Public presentation. Kind: software (the product's own screens are the pictures, as live HTML,
 * never stock photos). One section per screen; the hero enters once on load (.enter); every number
 * on the mock screens is an example and says so in the frame.
 */

const YEAR = new Date().getFullYear();
const cta = "group inline-flex min-h-14 items-center justify-center gap-2 rounded-sm px-6 text-[16px] font-[600] transition-[background-color,transform] duration-200 active:scale-[0.97]";

/** A phone frame around a live mock screen. */
function Phone({ children, className, label }) {
  return (
    <figure aria-label={label} className={cn("mx-auto w-full max-w-[340px] rounded-[28px] md:max-w-[400px] border border-rule bg-paper p-2 shadow-[var(--shadow-lg)]", className)}>
      <div className="overflow-hidden rounded-[22px] border border-rule bg-bg">{children}</div>
    </figure>
  );
}

function MockBar({ title }) {
  return (
    <div className="flex items-center justify-between border-b border-rule px-4 py-3">
      <Brand className="[&_.brand-word]:text-[15px] [&_svg]:h-6" />
      <span className="text-[11px] font-[600] tracking-[0.08em] text-faint uppercase">{title}</span>
    </div>
  );
}

function Row({ left, right, className }) {
  return (
    <div className={cn("flex items-center justify-between gap-3 text-[14px]", className)}>
      <span className="min-w-0 truncate">{left}</span>
      <span className="num shrink-0 font-[600]">{right}</span>
    </div>
  );
}

/** The Hoje screen, as the barber sees it. */
function TodayMock() {
  return (
    <Phone label="Tela Hoje do app, com valores de exemplo">
      <MockBar title="Exemplo" />
      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-baseline justify-between">
          <span className="text-[14px] font-[600]">Hoje · sábado</span>
          <span className="text-[12.5px] text-muted">7 atendimentos</span>
        </div>
        <p className="display text-[46px] leading-none">R$ 385,00</p>
        <span className="flex min-h-12 items-center justify-center gap-2 rounded-sm bg-accent text-[15px] font-[600] text-accent-ink">+ Lançar atendimento</span>
        <div className="flex flex-col gap-2 rounded-sm border border-rule bg-paper p-3">
          <Row left={<span className="text-muted">10:40 · Corte disfarçado</span>} right="R$ 35,00" />
          <Row left={<span className="text-muted">11:15 · Corte + barba · João</span>} right="R$ 50,00" />
          <Row left={<span className="text-muted">12:30 · Platinado</span>} right="R$ 120,00" />
        </div>
        <div className="grid grid-cols-3 gap-2 text-center text-[12px]">
          {[
            ["Pix", "R$ 210"],
            ["Dinheiro", "R$ 105"],
            ["Crédito", "R$ 70"],
          ].map(([k, v]) => (
            <span key={k} className="rounded-sm bg-sunk px-1 py-2">
              <span className="block text-muted">{k}</span>
              <span className="num font-[600]">{v}</span>
            </span>
          ))}
        </div>
      </div>
    </Phone>
  );
}

/** Two partners, side by side: each sees their own money, only a name of the other. */
function PrivacyMock() {
  const card = (name, total, other) => (
    <div className="flex flex-col gap-3 rounded-sm border border-rule bg-paper p-4">
      <span className="flex items-center gap-2 text-[14px] font-[600]">
        <UserRound className="size-4 text-muted" aria-hidden /> Tela do {name}
      </span>
      <Row left={<span className="text-muted">Meu mês</span>} right={total} />
      <Row left={<span className="text-muted">Meus clientes</span>} right="38" />
      <div className="flex items-center justify-between gap-3 border-t border-rule pt-3 text-[14px]">
        <span className="text-muted">{other}</span>
        <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-faint">
          <EyeOff className="size-4" aria-hidden /> não aparece
        </span>
      </div>
    </div>
  );
  return (
    <div aria-label="Dois sócios, cada um vendo só o próprio caixa (exemplo)" className="grid gap-3 xl:grid-cols-2">
      {card("Rafael", "R$ 6.420,00", "Caixa do Diego")}
      {card("Diego", "R$ 5.180,00", "Caixa do Rafael")}
    </div>
  );
}

/** The shared bills: the only numbers both partners see (blue = shared). */
function SharedMock() {
  return (
    <Phone label="Contas da barbearia, com valores de exemplo">
      <MockBar title="Exemplo" />
      <div className="flex flex-col gap-3 p-4">
        <div className="flex flex-col gap-1 rounded-sm border border-shared bg-shared-soft p-3">
          <span className="text-[11px] font-[700] tracking-[0.08em] text-shared-text uppercase">Contas da barbearia</span>
          <span className="text-[14px]">Você deve ao Diego</span>
          <span className="display text-[34px] leading-none text-neg">R$ 85,00</span>
        </div>
        <div className="flex flex-col gap-2 rounded-sm border border-rule bg-paper p-3">
          <Row left="Aluguel · pago pelo Rafael" right="R$ 1.400,00" />
          <Row left="Lâminas · pago pelo Diego" right="R$ 32,00" />
          <Row left="Luz · pago pelo Diego" right="R$ 186,00" />
        </div>
        <p className="text-[13px] text-muted">Tudo dividido meio a meio. Só quem lançou edita ou desfaz.</p>
      </div>
    </Phone>
  );
}

/** A Telegram chat: type the cut, check the draft, tap Salvar. */
function ChatMock() {
  return (
    <Phone label="Conversa com o bot no Telegram (exemplo)">
      <div className="flex items-center gap-2 border-b border-rule px-4 py-3 text-[14px] font-[600]">
        <Send className="size-4 text-shared-text" aria-hidden /> Bot da barbearia
      </div>
      <div className="flex flex-col gap-3 p-4 text-[14px]">
        <span className="ml-auto rounded-sm bg-ink px-3 py-2 text-bg">corte disfarçado 35 pix</span>
        <div className="mr-6 flex flex-col gap-2 rounded-sm border border-rule bg-paper p-3">
          <span className="font-[600]">Confere?</span>
          <Row left={<span className="text-muted">Corte disfarçado</span>} right="R$ 35,00" />
          <Row left={<span className="text-muted">Pagamento</span>} right="Pix" />
          <div className="grid grid-cols-3 gap-1.5 pt-1 text-center text-[13px] font-[600]">
            <span className="rounded-sm bg-accent py-2 text-accent-ink">Salvar</span>
            <span className="rounded-sm border border-field py-2">Editar</span>
            <span className="rounded-sm border border-field py-2">Cancelar</span>
          </div>
        </div>
        <span className="mr-6 flex items-center gap-1.5 rounded-sm bg-pos-soft px-3 py-2 text-pos">
          <Check className="size-4" aria-hidden /> Salvo. Hoje: R$ 420,00
        </span>
      </div>
    </Phone>
  );
}

function Section({ id, title, children, text, visual, flip }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="flex min-h-[100svh] items-center border-t border-rule py-16">
      <div className={cn("mx-auto grid w-full max-w-[1120px] items-center gap-10 px-[max(16px,env(safe-area-inset-left))] md:grid-cols-2 md:gap-16", flip && "md:[&>*:first-child]:order-2")}>
        <div className="flex min-w-0 flex-col gap-5">
          <h2 id={`${id}-title`} className="display text-[clamp(2.2rem,5vw,3.6rem)] uppercase">
            {title}
          </h2>
          <p className="max-w-[52ch] text-[17px] leading-relaxed text-ink-2 md:text-[19px]">{text}</p>
          {children}
        </div>
        <div className="min-w-0">{visual}</div>
      </div>
    </section>
  );
}

export function LandingPage() {
  useTheme();
  const { status } = useAuth();
  const signedIn = status === "authenticated";
  return (
    <div className="min-h-dvh bg-bg text-ink">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-sm focus:bg-ink focus:px-3 focus:py-2 focus:text-bg">
        Pular para o conteúdo
      </a>
      <header className="sticky top-0 z-30 border-b border-rule bg-bg/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1120px] items-center gap-3 px-[max(16px,env(safe-area-inset-left))]">
          <Link to="/" aria-label={`${APP_NAME} — início`} className="min-w-0 rounded-sm">
            <Brand />
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle className="size-12" />
            <Link to={signedIn ? "/hoje" : "/login"} className="inline-flex min-h-12 items-center rounded-sm px-4 text-[15px] font-[600] text-ink transition-colors hover:bg-sunk">
              {signedIn ? "Abrir o app" : "Entrar"}
            </Link>
          </div>
        </div>
      </header>

      <main id="conteudo">
        <section aria-labelledby="hero-title" className="flex min-h-[calc(100svh-4rem)] items-center py-12">
          <div className="enter mx-auto grid w-full max-w-[1120px] items-center gap-12 px-[max(16px,env(safe-area-inset-left))] md:grid-cols-[1.1fr_1fr]">
            <div className="flex min-w-0 flex-col gap-6">
              <p className="label text-[14px] font-[600] text-accent-text">Para barbearias de sócios</p>
              <h1 id="hero-title" className="display text-[clamp(2.8rem,7vw,5.2rem)] uppercase">
                O caixa da barbearia, com cada sócio no seu
              </h1>
              <p className="max-w-[48ch] text-[18px] leading-relaxed text-ink-2">
                Lance um corte em 3 toques, sem largar o cliente. Cada barbeiro vê só o próprio dinheiro, e o aluguel, as lâminas e a luz se dividem sozinhos.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Link to="/criar-conta" className={cn(cta, "bg-accent text-accent-ink hover:bg-accent-hover")}>
                  Criar conta da barbearia
                  <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" aria-hidden />
                </Link>
                <DemoButton className="min-h-14 justify-center px-6 text-[16px]" />
              </div>
            </div>
            <TodayMock />
          </div>
        </section>

        <Section
          id="privacidade"
          title="Cada um vê o próprio caixa"
          text="Faturamento, clientes e relatórios são de quem atendeu. O seu sócio vê seu nome e mais nada: nem o total do mês, nem a soma da barbearia."
          visual={<PrivacyMock />}
        >
          <p className="flex items-center gap-2 text-[15px] font-[560] text-muted">
            <Lock className="size-4" aria-hidden /> Nem o administrador do app vê valores.
          </p>
        </Section>

        <Section
          id="contas"
          flip
          title="Contas divididas sem briga"
          text="Quem pagou o aluguel, quem comprou gilete, quem deve quanto a quem. Os dois veem cada lançamento das contas da barbearia, e o acerto zera a diferença."
          visual={<SharedMock />}
        />

        <Section
          id="telegram"
          title="Lance pelo Telegram"
          text="Escreva “corte disfarçado 35 pix” para o bot, confira o rascunho e toque em Salvar. Nada entra no caixa antes disso. No app, os relatórios mostram o dia, a semana e o mês."
          visual={<ChatMock />}
        />

        <section aria-labelledby="close-title" className="flex min-h-[70svh] items-center border-t border-rule bg-ink py-16 text-bg">
          <div className="mx-auto flex w-full max-w-[1120px] flex-col items-start gap-6 px-[max(16px,env(safe-area-inset-left))]">
            <h2 id="close-title" className="display max-w-[16ch] text-[clamp(2.4rem,6vw,4.4rem)] uppercase">
              Abra o caixa da sua barbearia
            </h2>
            <p className="max-w-[50ch] text-[17px] text-bg/80">Crie a conta, convide o seu sócio pelo link e lance o primeiro corte hoje.</p>
            <Link to="/criar-conta" className={cn(cta, "w-full bg-accent text-accent-ink hover:bg-accent-hover sm:w-auto")}>
              Criar conta da barbearia
              <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" aria-hidden />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-rule py-8">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-4 px-[max(16px,env(safe-area-inset-left))] text-[14px] text-muted">
          <Brand />
          <span>© {YEAR} {APP_NAME}</span>
        </div>
      </footer>
    </div>
  );
}
