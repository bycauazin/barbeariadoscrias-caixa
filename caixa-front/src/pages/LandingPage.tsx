import { ArrowRight, Banknote, ChevronDown, Download, History, Lock, type LucideIcon, Pause, Play, Send, Tags, Users } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { APP_NAME, Brand } from "@/components/layout/Brand";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { DemoButton } from "@/components/ui/DemoButton";
import { cn } from "@/lib/cn";
import { useTheme } from "@/lib/theme";
import { DesktopApp, PAYMENTS, PartnerCard, PaymentRow, Phone, SaveBar, ServiceGrid, TodayScreen, UndoToast } from "./landing/mocks";

/*
 * Public presentation. Kind: software (tasteskill 2.5) — the product's own screens are the
 * pictures, as live HTML (pages/landing/mocks.tsx), with the Barbearia dos Crias price table.
 * Deal: the client's own approved palette (bone, graphite, pole red; pole blue only for what is
 * shared) and Barlow Condensed + Inter; the pole stripes as the one brand ground; rhythm
 * "dark-band"; close "close-type". Moments: the hero enters once (data-enter) and the "3 toques"
 * loop (one beat a step, pause button, still under reduced motion). No stock photographs: none
 * fit (the shop's own photographs go here when there are some). What is not built yet (Telegram
 * bot, contas da barbearia) is marked "em breve", never sold as ready.
 */

const YEAR = new Date().getFullYear();
const wrap = "mx-auto w-full max-w-[1200px] px-5 sm:px-8";
const cta =
  "group inline-flex min-h-14 items-center justify-center gap-2 rounded-sm px-6 text-[16px] font-[620] transition-[background-color,transform,box-shadow] duration-200 hover:-translate-y-px active:translate-y-0 active:scale-[0.98] focus-visible:shadow-[0_0_0_3px_var(--focus-ring)]";
const h2 = "display text-[clamp(2.4rem,5.2vw,4.2rem)] uppercase leading-[0.98]";
const lead = "max-w-[54ch] text-[17px] leading-relaxed text-ink-2 md:text-[19px]";

function Screen({ id, label, className, children }: { id?: string; label: string; className?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={label} className={cn("flex min-h-[100svh] items-center py-20 md:py-24", className)}>
      <div className={wrap}>{children}</div>
    </section>
  );
}

function Primary({ children = "Criar conta da barbearia", className }: { children?: ReactNode; className?: string }) {
  return (
    <Link to="/criar-conta" className={cn(cta, "bg-accent text-accent-ink hover:bg-accent-hover", className)}>
      {children}
      <ArrowRight className="size-5 transition-transform duration-200 group-hover:translate-x-1" aria-hidden />
    </Link>
  );
}

// ─────────────────────────────── 1. Hero ───────────────────────────────

function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative flex min-h-[calc(100svh-4rem)] items-center overflow-hidden py-12 md:py-16">
      {/* The pole stripes: a band behind the phone, the shop sign of the page. */}
      <div aria-hidden className="pole-stripes absolute inset-y-0 right-0 hidden w-[38%] opacity-95 lg:block [mask-image:linear-gradient(90deg,transparent,black_30%)]" />
      <div className={cn(wrap, "relative grid items-center gap-12 lg:grid-cols-[1.15fr_1fr] lg:gap-8")}>
        <div data-enter className="flex min-w-0 flex-col gap-7">
          <p className="flex items-center gap-2 text-[14px] font-[640] tracking-[0.06em] text-accent-text uppercase">
            <span className="h-[3px] w-8 bg-accent" aria-hidden /> Caixa para barbearia de sócios
          </p>
          <h1 id="hero-title" className="display text-[clamp(3rem,7.6vw,6.4rem)] leading-[0.92] uppercase">
            Cada sócio no seu caixa. As contas, <span className="text-accent-text">no meio.</span>
          </h1>
          <div className="flex flex-col gap-7">
            <p className="max-w-[46ch] text-[18px] leading-relaxed text-ink-2 md:text-[20px]">
              Lançar um corte leva 3 toques: serviço, pagamento, Salvar. Cada barbeiro vê o próprio dinheiro, e o fechamento do dia sai separado por Pix, dinheiro, débito e crédito.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Primary />
              <DemoButton className="min-h-14 justify-center px-6 text-[16px] transition-transform hover:-translate-y-px" />
            </div>
          </div>
        </div>
        <div data-enter className="relative mx-auto w-full max-w-[400px] lg:mr-0">
          <Phone label="Tela Hoje do app, com a lista de serviços da Barbearia dos Crias" className="relative z-10 mx-auto">
            <TodayScreen rows={3} />
          </Phone>
          <div className="absolute -bottom-6 -left-4 z-20 w-[260px] sm:-left-16 sm:w-[290px]">
            <UndoToast />
          </div>
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────── 2. The app ───────────────────────────────

function AppSection() {
  return (
    <Screen id="o-app" label="app-title" className="border-t border-rule bg-paper">
      <div className="flex flex-col gap-10">
        <div className="grid gap-6 md:grid-cols-2 md:items-end">
          <h2 id="app-title" className={h2}>
            O dia inteiro numa tela
          </h2>
          <p className={lead}>
            A lista do dia em ordem de hora, o total e o fechamento por forma de pagamento. Toque num atendimento para corrigir o preço, o pagamento ou o cliente. Funciona no celular e no computador.
          </p>
        </div>
        <DesktopApp />
      </div>
    </Screen>
  );
}

// ─────────────────────────────── 3. Three taps (moment) ───────────────────────────────

const STEPS = [
  { title: "O serviço", text: "Os que você mais faz aparecem primeiro. Corte e barba? Toque nos dois." },
  { title: "O pagamento", text: "Pix, dinheiro, débito ou crédito. Sem taxa de maquininha no meio da conta." },
  { title: "Salvar", text: "Entrou no seu caixa. Errou? O aviso traz o botão Desfazer." },
];

/** The loop: one step lights each beat (1.2 s), 3.6 s a round. Pausable; still under reduced motion. */
function useBeat(count: number, ms: number) {
  const [beat, setBeat] = useState(count - 1);
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    if (!playing) return undefined;
    const timer = setInterval(() => setBeat((b) => (b + 1) % count), ms);
    return () => clearInterval(timer);
  }, [playing, count, ms]);
  return { beat, playing, toggle: () => setPlaying((p) => !p) };
}

function ThreeTaps() {
  const { beat, playing, toggle } = useBeat(3, 1200);
  const service = "Disfarçado na máquina";
  /** What each step's mock shows: tapped services, the payment, and which control pulses. */
  const states: { picked: string[]; payment: string | null; total: string; pulse?: string; pulsePay?: string; pulseSave?: boolean; ready?: boolean; saved?: boolean }[] = [
    { picked: [service], pulse: service, payment: null, total: "R$ 50,00", ready: false },
    { picked: [service], payment: "Pix", pulsePay: "Pix", total: "R$ 50,00" },
    { picked: [service], payment: "Pix", pulseSave: true, total: "R$ 50,00", saved: true },
  ];
  return (
    <Screen id="tres-toques" label="taps-title" className="border-t border-rule">
      <div className="flex flex-col gap-10">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <h2 id="taps-title" className={cn(h2, "max-w-[14ch]")}>
            Três toques e o cliente nem levantou
          </h2>
          <button
            type="button"
            onClick={toggle}
            aria-pressed={!playing}
            className="inline-flex min-h-12 items-center gap-2 rounded-full border border-field px-4 text-[14px] font-[580] transition-colors hover:bg-sunk"
          >
            {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
            {playing ? "Pausar animação" : "Tocar animação"}
          </button>
        </div>
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map((step, i) => {
            const s = states[i]!; // one state per step: both lists have 3
            const on = beat === i;
            return (
              <li key={step.title} className={cn("flex flex-col gap-4 rounded-lg border bg-paper p-5 transition-[border-color,box-shadow] duration-300", on ? "border-accent shadow-[var(--shadow-lg)]" : "border-rule")}>
                <div className="flex items-baseline gap-3">
                  <span className={cn("display text-[44px] leading-none transition-colors duration-300", on ? "text-accent-text" : "text-faint")}>{i + 1}</span>
                  <h3 className="display text-[24px] uppercase">{step.title}</h3>
                </div>
                <p className="text-[15.5px] leading-relaxed text-ink-2">{step.text}</p>
                <div className="mt-auto flex flex-col gap-2.5 rounded-sm border border-rule bg-bg p-3" aria-hidden>
                  {i === 0 && <ServiceGrid picked={s.picked} pulse={on ? s.pulse : undefined} count={4} />}
                  {i > 0 && <PaymentRow selected={s.payment} pulse={on ? s.pulsePay : undefined} />}
                  {i > 0 && <SaveBar total={s.total} pulse={on && s.pulseSave} />}
                  {i === 2 && <UndoToast text="Lançado: R$ 50,00." />}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </Screen>
  );
}

// ─────────────────────────────── 4. Privacy (dark band) ───────────────────────────────

function Privacy() {
  return (
    <Screen id="privacidade" label="privacy-title" className="bg-ink text-bg">
      <div className="grid items-center gap-12 md:grid-cols-[1fr_1.05fr] md:gap-16">
        <div className="flex flex-col gap-6">
          <h2 id="privacy-title" className={h2}>
            Seu sócio vê seu nome. O seu dinheiro, não.
          </h2>
          <p className="max-w-[50ch] text-[17px] leading-relaxed text-bg/80 md:text-[19px]">
            Faturamento, clientes e relatórios são de quem atendeu. Não existe ranking entre barbeiros nem “a barbearia faturou tanto”: essa soma entregaria o número do outro.
          </p>
          <ul className="flex flex-col gap-3 text-[15.5px] text-bg/85">
            <li className="flex items-start gap-3">
              <Lock className="mt-0.5 size-5 shrink-0" aria-hidden /> Nem o administrador do app vê valores. Ele só libera o cadastro da barbearia.
            </li>
            <li className="flex items-start gap-3">
              <Download className="mt-0.5 size-5 shrink-0" aria-hidden /> Seus dados são seus: baixe tudo ou apague a conta quando quiser.
            </li>
          </ul>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <PartnerCard name="Rafael" other="Diego" month="R$ 6.420,00" clients="38" />
          <PartnerCard name="Diego" other="Rafael" month="R$ 5.180,00" clients="31" />
        </div>
      </div>
    </Screen>
  );
}

// ─────────────────────────────── 5. The rest of the day (bento) ───────────────────────────────

function Tile({ icon: Icon, title, text, children, className }: { icon: LucideIcon; title: string; text: string; children?: ReactNode; className?: string }) {
  return (
    <article className={cn("flex flex-col gap-4 rounded-lg border border-rule bg-paper p-6", className)}>
      <span className="grid size-11 place-items-center rounded-sm bg-accent-soft text-accent-text">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="flex flex-col gap-1.5">
        <h3 className="display text-[26px] uppercase">{title}</h3>
        <p className="text-[15.5px] leading-relaxed text-ink-2">{text}</p>
      </div>
      {children && (
        <div className="mt-auto" aria-hidden>
          {children}
        </div>
      )}
    </article>
  );
}

function Features() {
  return (
    <Screen id="recursos" label="features-title" className="border-t border-rule">
      <div className="flex flex-col gap-10">
        <h2 id="features-title" className={cn(h2, "max-w-[18ch]")}>
          O fechamento confere com a gaveta
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Tile icon={Banknote} title="Fechamento do dia" text="O total do dia por forma de pagamento: o dinheiro da gaveta de um lado, o Pix e os cartões na conta do outro.">
            <div className="grid grid-cols-4 gap-2">
              {PAYMENTS.map(({ key, total }) => (
                <span key={key} className="rounded-sm bg-sunk px-2.5 py-2">
                  <span className="block text-[11.5px] text-muted">{key}</span>
                  <span className="num text-[14px] font-[650]">{total}</span>
                </span>
              ))}
            </div>
          </Tile>
          <Tile icon={History} title="Desfazer de verdade" text="Cada lançamento, edição ou exclusão fica no histórico, e desfazer volta tudo como estava. Só você vê o seu.">
            <UndoToast text="Atendimento excluído." />
          </Tile>
          <Tile icon={Tags} title="Uma tabela de preços" text="A lista de serviços é da barbearia. Mudou o preço, o sócio vê quem mudou. Os atendimentos antigos guardam o preço cobrado.">
            <p className="rounded-sm bg-sunk px-3 py-2.5 text-[13.5px]">
              <span className="font-[620]">Diego</span> mudou o preço do “Disfarçado na máquina” de R$ 45,00 para R$ 50,00
            </p>
          </Tile>
          <Tile icon={Users} title="Clientes sem cadastro" text="Digite o nome no lançamento e pronto: na próxima vez ele aparece como sugestão. Cada barbeiro tem os próprios clientes." />
        </div>
      </div>
    </Screen>
  );
}

// ─────────────────────────────── 6. Coming next ───────────────────────────────

function Soon() {
  return (
    <Screen id="em-breve" label="soon-title" className="border-t border-rule bg-paper">
      <div className="flex flex-col gap-10">
        <div className="grid gap-6 md:grid-cols-2 md:items-end">
          <h2 id="soon-title" className={h2}>
            O que chega nas próximas versões
          </h2>
          <p className={lead}>Os dois estão em construção. Até lá, tudo se lança e se confere pelo app.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <article className="flex flex-col gap-5 rounded-lg border border-rule bg-bg p-6">
            <div className="flex items-center justify-between gap-3">
              <h3 className="display flex items-center gap-2 text-[26px] uppercase">
                <Send className="size-5 text-shared-text" aria-hidden /> Lançar pelo Telegram
              </h3>
              <span className="rounded-full bg-sunk px-3 py-1 text-[12px] font-[640] text-muted">Em breve</span>
            </div>
            <p className="text-[15.5px] leading-relaxed text-ink-2">Escreva “disfarçado 50 pix” para o bot, confira o rascunho e toque em Salvar. Nada entra no caixa antes disso.</p>
            <div className="mt-auto flex flex-col gap-2 text-[13.5px]" aria-hidden>
              <span className="ml-auto rounded-sm bg-ink px-3 py-2 text-bg">disfarçado 50 pix</span>
              <span className="mr-10 rounded-sm border border-rule bg-paper px-3 py-2">
                Disfarçado na máquina · R$ 50,00 · Pix. <span className="font-[620]">Salvar?</span>
              </span>
            </div>
          </article>
          <article className="flex flex-col gap-5 rounded-lg border border-shared bg-shared-soft p-6">
            <div className="flex items-center justify-between gap-3">
              <h3 className="display text-[26px] text-shared-text uppercase">Contas da barbearia</h3>
              <span className="rounded-full bg-paper px-3 py-1 text-[12px] font-[640] text-muted">Em breve</span>
            </div>
            <p className="text-[15.5px] leading-relaxed text-ink-2">Aluguel, lâminas, luz: quem pagou o quê e quem deve quanto a quem, dividido meio a meio. Os dois veem cada conta, e só quem lançou edita.</p>
            <div className="mt-auto flex items-baseline justify-between rounded-sm border border-shared/40 bg-paper px-4 py-3" aria-hidden>
              <span className="text-[14px]">Você deve ao Diego</span>
              <span className="display num text-[28px] leading-none text-neg">R$ 85,00</span>
            </div>
          </article>
        </div>
      </div>
    </Screen>
  );
}

// ─────────────────────────────── 7. FAQ ───────────────────────────────

const FAQ = [
  ["Meu sócio consegue ver quanto eu fiz?", "Não. Ele vê seu nome e a lista de serviços da barbearia. Atendimentos, clientes e totais são só seus, inclusive no histórico."],
  ["Precisa instalar alguma coisa?", "Não. Abre no navegador do celular ou do computador. Se quiser, instale na tela inicial e ele abre como um app."],
  ["E se eu lançar errado?", "Toque no atendimento e corrija, ou exclua. O aviso logo depois traz o Desfazer, e o histórico guarda cada mudança."],
  ["Dá para lançar um atendimento de ontem?", "Dá. Em “Hora, data ou observação”, escolha a data. Só não aceita data no futuro."],
  ["Como entra o meu sócio?", "Você gera um link de convite na tela da barbearia. Ele vale por 7 dias e funciona uma vez."],
];

function Faq() {
  return (
    <Screen id="perguntas" label="faq-title" className="border-t border-rule">
      <div className="grid gap-10 md:grid-cols-[1fr_1.4fr] md:gap-16">
        <h2 id="faq-title" className={h2}>
          Perguntas de quem divide a barbearia
        </h2>
        <div className="divide-y divide-rule border-y border-rule">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group">
              <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-4 text-[17px] font-[600] marker:hidden hover:text-accent-text [&::-webkit-details-marker]:hidden">
                {q}
                <ChevronDown className="size-5 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180" aria-hidden />
              </summary>
              <p className="max-w-[60ch] pb-5 text-[16px] leading-relaxed text-ink-2">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </Screen>
  );
}

// ─────────────────────────────── 8. Close ───────────────────────────────

function Close() {
  return (
    <section aria-labelledby="close-title" className="relative flex min-h-[100svh] items-center overflow-hidden bg-ink py-20 text-bg">
      <div aria-hidden className="pole-stripes absolute inset-x-0 top-0 h-3" />
      <div className={cn(wrap, "flex flex-col items-start gap-8")}>
        <h2 id="close-title" className="display max-w-[12ch] text-[clamp(3.4rem,10vw,8.6rem)] leading-[0.9] uppercase">
          Abra o caixa da sua barbearia
        </h2>
        <p className="max-w-[48ch] text-[18px] leading-relaxed text-bg/80">Crie a conta, convide o seu sócio pelo link e lance o primeiro corte ainda hoje.</p>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Primary className="w-full sm:w-auto" />
          <DemoButton variant="accent" className="min-h-14 justify-center border border-bg/30 bg-transparent px-6 text-[16px] text-bg hover:bg-bg/10" />
        </div>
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
        <div className={cn(wrap, "flex h-16 items-center gap-3")}>
          <Link to="/" aria-label={`${APP_NAME}, início`} className="min-w-0 rounded-sm">
            <Brand />
          </Link>
          <nav aria-label="Seções" className="ml-8 hidden items-center gap-1 lg:flex">
            {[
              ["#o-app", "O app"],
              ["#tres-toques", "Como lança"],
              ["#privacidade", "Privacidade"],
              ["#perguntas", "Perguntas"],
            ].map(([href, label]) => (
              <a key={href} href={href} className="rounded-sm px-3 py-2 text-[14.5px] font-[560] text-muted underline-offset-[6px] transition-colors hover:text-ink hover:underline">
                {label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle className="size-12" />
            <Link to={signedIn ? "/hoje" : "/login"} className="inline-flex min-h-12 items-center rounded-sm px-4 text-[15px] font-[600] text-ink transition-colors hover:bg-sunk">
              {signedIn ? "Abrir o app" : "Entrar"}
            </Link>
          </div>
        </div>
      </header>

      <main id="conteudo">
        <Hero />
        <AppSection />
        <ThreeTaps />
        <Privacy />
        <Features />
        <Soon />
        <Faq />
        <Close />
      </main>

      <footer className="border-t border-rule py-8">
        <div className={cn(wrap, "flex flex-wrap items-center justify-between gap-4 text-[14px] text-muted")}>
          <Brand />
          <span>
            © {YEAR} {APP_NAME}
          </span>
        </div>
      </footer>
    </div>
  );
}
