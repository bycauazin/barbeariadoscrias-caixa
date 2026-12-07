import {
  ArrowLeftRight,
  ArrowRight,
  Banknote,
  ChartColumn,
  Check,
  ChevronDown,
  Clock,
  EyeOff,
  type LucideIcon,
  MessageCircle,
  Pointer,
  ScanEye,
  Scissors as ScissorsIcon,
  Send,
  TrendingUp,
  Undo2,
  UserX,
  Users,
} from "lucide-react";
import { type MouseEvent, type ReactNode, Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { APP_NAME, Brand, BrandMark } from "@/components/layout/Brand";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { DemoButton } from "@/components/ui/DemoButton";
import { cn } from "@/lib/cn";
import { useTheme } from "@/lib/theme";
import { prefersReducedMotion, shouldPlayIntro, useCutNavigate } from "./landing/cut";
import "./landing/landing.css";
import { TelegramPhone } from "./landing/chat";
import { PAYMENTS, PaymentRow, SaveBar, ServiceGrid, UndoToast } from "./landing/mocks";
import { CutHeading, CutRun, IntroCut, ScissorsCursor, SideClipper } from "./landing/motion";
import { SectionRail } from "./landing/rail";
import { ReportsDash } from "./landing/reports";

const Pole3D = lazy(() => import("./landing/Pole3D"));

/*
 * Public presentation. Kind: software (tasteskill 2.5): the app's own screens as live HTML
 * (landing/mocks.tsx) with the Barbearia dos Crias price table, and one effect: the 3D barber pole in
 * the hero (landing/Pole3D.tsx, lazy). The client's own palette (bone, graphite, pole red; pole blue
 * only for what is shared) with Barlow Condensed + Inter. Square corners and hairline rules, no rounded
 * cards; each point is an icon and a short line. Short on purpose (the client, 2026-12-05): the app is
 * simple, it records payments; the Telegram bot comes right after the hero, then the app, then the
 * Relatórios (dashboards). Privacy is one line among the features, not a section.
 * Motion, chosen by the client from docs/prototipos/animacoes-landing.html (landing/motion.tsx):
 * intro cut (E2), scissors cursor (C2; taps on phones), headings cut and joined (R3), pole buttons (B1),
 * the page cut when leaving for Entrar / Criar conta (T3), scissors crossing the section lines (from the
 * third section on: the hero's pole travels over the second one) and a hair clipper down the left margin.
 * Everything rests under reduced motion.
 */

const YEAR = new Date().getFullYear();
const wrap = "landing-wrap mx-auto w-full max-w-[1200px] px-5 sm:px-8";
const btn =
  "pole-btn group inline-flex min-h-14 items-center justify-center gap-2 rounded-none px-6 text-[16px] font-[620] transition-[background-color,transform] duration-200 hover:-translate-y-px active:translate-y-0 active:scale-[0.98] focus-visible:shadow-[0_0_0_3px_var(--focus-ring)]";
const h2 = "display text-[clamp(2.4rem,6.4vw,4.4rem)] uppercase leading-[0.95]";

/** A link that leaves the landing with the page cut (T3); a modified click opens it normally. */
function CutLink({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  const cut = useCutNavigate();
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    cut(to);
  };
  return (
    <Link to={to} onClick={onClick} className={className}>
      {children}
    </Link>
  );
}

function Primary({ children = "Criar conta da barbearia", className }: { children?: ReactNode; className?: string }) {
  return (
    <CutLink to="/criar-conta" className={cn(btn, "bg-accent text-accent-ink hover:bg-accent-hover", className)}>
      {children}
      <ArrowRight className="size-5 transition-transform duration-200 group-hover:translate-x-1" aria-hidden />
    </CutLink>
  );
}

function Screen({ id, label, className, cut, children }: { id: string; label: string; className?: string; cut?: "light" | "dark"; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={label} className={cn("relative flex min-h-[100svh] items-center py-20 md:py-24", cut === "dark" ? "grain-light" : "grain", className)}>
      {cut && <CutRun tone={cut} />}
      <div className={wrap}>{children}</div>
    </section>
  );
}

type Point = { icon: LucideIcon; title: string; text?: string };

/** Points split by hairlines: an icon, a short title, at most one line under it. */
function Points({ items, className, dark, active }: { items: Point[]; className?: string; dark?: boolean; active?: number }) {
  return (
    <ul className={cn("grid border-t", dark ? "border-bg/20" : "border-rule", className)}>
      {items.map(({ icon: Icon, title, text }, i) => (
        <li key={title} className={cn("flex flex-col gap-2 border-b py-4 pr-4", dark ? "border-bg/20" : "border-rule")}>
          <Icon className={cn("size-6 transition-transform duration-300", dark ? "text-bg" : "text-accent-text", active === i && "scale-125")} strokeWidth={1.8} aria-hidden />
          <span className={cn("display text-[20px] leading-none uppercase transition-colors duration-300 sm:text-[23px]", active === i && "text-accent-text")}>{title}</span>
          {text && <span className={cn("text-[14px] leading-snug", dark ? "text-bg/75" : "text-muted")}>{text}</span>}
        </li>
      ))}
    </ul>
  );
}

// ─────────────────────────────── 1. Hero ───────────────────────────────

const FACTS: Point[] = [
  { icon: Send, title: "Pelo Telegram", text: "escreva e salve" },
  { icon: ScissorsIcon, title: "3 toques", text: "no app" },
  { icon: ChartColumn, title: "Relatórios", text: "o seu mês em gráficos" },
];

function PoleStill() {
  return (
    <div className="grid size-full place-items-center">
      <BrandMark className="h-[80%]" />
    </div>
  );
}

/** Under the pole on touch screens: a hand swaying sideways, until the first touch on the pole (landing.css). */
function DragHint({ gone }: { gone: boolean }) {
  return (
    <span className="drag-hint" data-gone={gone || undefined} aria-hidden="true">
      <span className="drag-hint-hand">
        <ArrowLeftRight className="size-3.5" strokeWidth={2} />
        <Pointer className="size-5" strokeWidth={1.8} />
      </span>
      gire
    </span>
  );
}

/** Where a text ends on the right: the widest line of a heading's visible copy (for docking beside it). */
function textRight(heading: Element | null) {
  if (!heading) return null;
  const range = document.createRange();
  range.selectNodeContents(heading);
  let right = 0;
  for (const r of range.getClientRects()) right = Math.max(right, r.right);
  return right || null;
}

/**
 * Scrolling down, the pole flies to the second section and lands right beside the end of the Telegram
 * heading (#pole-dock gives the height and the room; the text gives the side): along an arc, leaning, and
 * shrinking. The flight keeps its own time (as the notebook on bycauazin.com.br): the scroll only says where
 * it should be, and it goes there on its own, smooth, whatever the scroll speed. It leaves when the middle of
 * the pole (its slot in the hero) goes up past 30% of the screen, while it is still in sight, and comes home
 * when it goes back below 40% (the gap keeps it from going back and forth near the point). Parked, it is held to its place on the page (scrolls with the text).
 * Read from the page on each frame, so it follows any layout. Off under reduced motion.
 */
const FLY_AT = 0.3;
const FLY_GAP = 0.1;
const FLY_SECONDS = 0.9;

function usePoleDock(enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [moved, setMoved] = useState(false);
  useEffect(() => {
    const stage = ref.current;
    const slot = stage?.parentElement;
    if (!stage || !slot || !enabled || prefersReducedMotion()) return undefined;
    let raf = 0;
    // pos: 0 = home, 1 = docked. A flight goes from `from` to `target`, starting at `start` (seconds).
    const flight = { pos: -1, from: 0, target: 0, start: 0, dur: 0 };
    const place = (nowMs: number) => {
      raf = 0;
      const now = nowMs / 1000;
      const y = window.scrollY;
      const vh = window.innerHeight;
      const a = slot.getBoundingClientRect();
      const dockEl = document.getElementById("pole-dock");
      const b = dockEl?.getBoundingClientRect();
      if (!b || !a.height) {
        stage.style.transform = "";
        return;
      }
      const home = { x: a.left + a.width / 2, y: a.top + y + a.height / 2 };
      const end = textRight(dockEl!.parentElement?.querySelector(".cut-h-a") ?? null);
      const dock = {
        x: end === null ? b.left + b.width / 2 : Math.min(b.right - b.width / 2, end + 12 + b.width / 2),
        y: b.top + y + b.height / 2,
      };
      if (dock.y <= home.y) {
        stage.style.transform = "";
        return;
      }
      const poleMid = a.top + a.height / 2; // the slot stays put; only the stage flies
      // On a phone the pole may sit above 40% even at the very top of the page: then it would never come
      // home. So both points stay below where it sits with the page at the top.
      const top = poleMid + y;
      const leave = Math.min(vh * FLY_AT, top - 60);
      const back = Math.min(vh * (FLY_AT + FLY_GAP), (leave + top) / 2);
      const target = poleMid < (flight.target === 1 ? back : leave) ? 1 : 0;
      if (flight.pos < 0) flight.pos = flight.from = flight.target = target; // opened mid-page: no flight
      if (target !== flight.target) {
        flight.from = flight.pos;
        flight.target = target;
        flight.start = now;
        flight.dur = Math.max(0.45, Math.abs(target - flight.from) * FLY_SECONDS); // turning back midway: shorter
      }
      const f = flight.dur ? Math.min(1, Math.max(0, (now - flight.start) / flight.dur)) : 1;
      const ease = f < 0.5 ? 4 * f ** 3 : 1 - (-2 * f + 2) ** 3 / 2; // in-out cubic
      flight.pos = flight.from + (flight.target - flight.from) * ease;
      const t = flight.pos;
      const e = t * t * (3 - 2 * t);
      const arc = Math.sin(Math.PI * t);
      const dx = (dock.x - home.x) * e - arc * Math.min(56, window.innerWidth * 0.12);
      const dy = (dock.y - home.y) * t;
      const scale = 1 + e * (b.height / a.height - 1);
      const flying = f < 1;
      stage.style.transform = t > 0 ? `translate3d(${dx}px, ${dy}px, 0) rotate(${(-arc * 14).toFixed(2)}deg) scale(${scale})` : "";
      stage.style.setProperty("--p", t.toFixed(3));
      stage.toggleAttribute("data-moving", flying && t > 0 && t < 1);
      setMoved(t > 0.02);
      if (flying) raf = requestAnimationFrame(place); // keeps going on its own until it lands
    };
    const request = () => {
      if (!raf) raf = requestAnimationFrame(place);
    };
    request();
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", request);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", request);
      window.removeEventListener("resize", request);
      stage.style.transform = "";
    };
  }, [enabled]);
  return { ref, moved };
}

function Hero({ ready }: { ready: boolean }) {
  const [gl, setGl] = useState(true);
  const [touched, setTouched] = useState(false);
  const onFail = useCallback(() => setGl(false), []);
  const { ref: poleRef, moved } = usePoleDock(ready);
  return (
    <section id="inicio" aria-labelledby="hero-title" className="grain relative">
      <div
        className={cn(
          wrap,
          "grid min-h-[calc(100svh-4rem)] grid-cols-[minmax(0,1fr)_88px] content-center gap-x-3 gap-y-8 py-10 sm:grid-cols-[minmax(0,1fr)_150px] lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)] lg:gap-x-10 lg:py-12",
        )}
      >
        <div className="col-start-1 row-start-1 flex min-w-0 flex-col justify-end gap-5 lg:justify-center">
          <p className="flex items-center gap-2 text-[13px] font-[650] tracking-[0.08em] text-accent-text uppercase">
            <span className="h-[3px] w-8 bg-accent" aria-hidden /> Caixa para barbearia de sócios
          </p>
          <CutHeading as="h1" id="hero-title" play={ready} className="display text-[clamp(2.7rem,8.6vw,6.8rem)] leading-[0.9] uppercase">
            Cada sócio no seu caixa. As contas, <span className="text-accent-text">no meio.</span>
          </CutHeading>
        </div>

        <div className="pole-slot col-start-2 row-start-1 h-[300px] self-center sm:h-[440px] lg:row-span-3 lg:h-[min(76svh,700px)]">
          <div ref={poleRef} className="pole-stage" onPointerDown={() => setTouched(true)}>
            {gl ? (
              <Suspense fallback={<PoleStill />}>
                <Pole3D play={ready} onFail={onFail} />
              </Suspense>
            ) : (
              <PoleStill />
            )}
            {gl && ready && <DragHint gone={touched || moved} />}
          </div>
        </div>

        <div key={ready ? "in" : "wait"} data-enter={ready || undefined} className={cn("col-span-2 flex flex-col gap-7 lg:col-span-1", !ready && "invisible")}>
          <Points items={FACTS} className="grid-cols-3 [&>li]:border-r [&>li]:pl-3 [&>li:first-child]:pl-0 [&>li:last-child]:border-r-0 sm:[&>li]:pl-5" />
          <div className="flex flex-col gap-3 sm:flex-row">
            <Primary />
            <DemoButton className="pole-btn min-h-14 justify-center rounded-none! px-6 text-[16px] transition-transform hover:-translate-y-px" />
          </div>
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────── 2. The Telegram bot (first, the client's priority) ───────────────────────────────

const BOT_STEPS: Point[] = [
  { icon: MessageCircle, title: "Escreva", text: "“degradê 45 pix”" },
  { icon: ScanEye, title: "Confira", text: "serviço, valor e forma" },
  { icon: Check, title: "Toque em Salvar", text: "e já está no seu caixa" },
];

function Telegram() {
  const [step, setStep] = useState<number | undefined>();
  return (
    <Screen id="telegram" label="bot-title" className="bg-paper">
      {/* Phone: heading, the chat, then the steps. Computer: the chat on the right of both. */}
      <div className="grid gap-8 lg:grid-cols-[1fr_0.9fr] lg:gap-x-16 lg:gap-y-8">
        <div className="relative pr-12 lg:self-end lg:pr-28">
          <CutHeading id="bot-title" className={h2}>
            Mande uma mensagem. O caixa anota.
          </CutHeading>
          {/* where the hero's pole lands (usePoleDock) */}
          <span id="pole-dock" aria-hidden="true" className="absolute right-0 bottom-0 h-[110px] w-10 lg:h-[190px] lg:w-24" />
        </div>
        <TelegramPhone onStep={setStep} className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center" />
        <div className="flex flex-col gap-6 lg:col-start-1 lg:row-start-2">
          <Points items={BOT_STEPS} active={step} className="grid-cols-3 [&>li]:border-r [&>li]:pl-3 [&>li:first-child]:pl-0 [&>li:last-child]:border-r-0 sm:[&>li]:pl-5" />
          <p className="text-[15px] text-muted">Ligue o seu chat em Configurações → Telegram. Cada barbeiro tem o seu.</p>
        </div>
      </div>
    </Screen>
  );
}

// ─────────────────────────────── 3. Three taps in the app (loop) ───────────────────────────────

const STEPS = [
  { title: "O serviço", text: "Os mais feitos vêm primeiro." },
  { title: "O pagamento", text: "Pix, dinheiro, débito ou crédito." },
  { title: "Salvar", text: "Errou? Tem Desfazer." },
];

/** One step lights each beat (1.2 s), only while the section is on screen; still under reduced motion. */
function useBeat(count: number, ms: number) {
  const ref = useRef<HTMLOListElement>(null);
  const [beat, setBeat] = useState(count - 1);
  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return undefined;
    let timer = 0;
    const io = new IntersectionObserver(([e]) => {
      window.clearInterval(timer);
      if (e?.isIntersecting) timer = window.setInterval(() => setBeat((b) => (b + 1) % count), ms);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      window.clearInterval(timer);
    };
  }, [count, ms]);
  return { ref, beat };
}

function ThreeTaps() {
  const { ref, beat } = useBeat(3, 1200);
  const service = "Disfarçado na máquina";
  return (
    <Screen id="no-app" label="taps-title" cut="light">
      <div className="flex flex-col gap-10">
        <CutHeading id="taps-title" className={cn(h2, "max-w-[16ch]")}>
          Ou três toques no app
        </CutHeading>
        <ol ref={ref} className="grid gap-8 md:grid-cols-3 md:gap-6">
          {STEPS.map((step, i) => {
            const on = beat === i;
            return (
              <li key={step.title} className={cn("flex flex-col gap-4 border-t-[3px] pt-5 transition-colors duration-300", on ? "border-accent" : "border-rule")}>
                <div className="flex items-baseline gap-3">
                  <span className={cn("display text-[52px] leading-none transition-colors duration-300", on ? "text-accent-text" : "text-faint")}>{i + 1}</span>
                  <span>
                    <h3 className="display text-[26px] leading-none uppercase">{step.title}</h3>
                    <p className="mt-1 text-[14.5px] text-muted">{step.text}</p>
                  </span>
                </div>
                <div className="flex flex-col gap-2.5 border border-rule bg-paper p-3" aria-hidden>
                  {i === 0 && <ServiceGrid picked={[service]} pulse={on ? service : undefined} count={4} />}
                  {i > 0 && <PaymentRow selected="Pix" pulse={on && i === 1 ? "Pix" : undefined} />}
                  {i > 0 && <SaveBar total="R$ 50,00" pulse={on && i === 2} />}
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

// ─────────────────────────────── 4. Relatórios (dark band) ───────────────────────────────

const REPORTS: Point[] = [
  { icon: TrendingUp, title: "Faturamento e lucro", text: "comparados com o mês passado" },
  { icon: Clock, title: "Horários cheios", text: "o dia e a hora que lota" },
  { icon: UserX, title: "Clientes sumidos", text: "quem não volta há um mês" },
];

function Reports() {
  return (
    <Screen id="relatorios" label="reports-title" cut="dark" className="bg-ink text-bg">
      <div className="flex flex-col gap-10">
        <div className="grid gap-8 lg:grid-cols-[1fr_1fr] lg:items-end lg:gap-16">
          <CutHeading id="reports-title" className={h2}>
            O seu mês num relance
          </CutHeading>
          <Points items={REPORTS} dark className="grid-cols-1 sm:grid-cols-3 sm:[&>li]:pr-5" />
        </div>
        <ReportsDash />
      </div>
    </Screen>
  );
}

// ─────────────────────────────── 5. The rest, in four ───────────────────────────────

const FEATURES: (Point & { shared?: boolean; visual?: ReactNode })[] = [
  {
    icon: Banknote,
    title: "Fechamento do dia",
    text: "A gaveta de um lado, Pix e cartões do outro.",
    visual: (
      <div className="grid grid-cols-4 gap-1">
        {PAYMENTS.map(({ key, total }) => (
          <span key={key} className="bg-sunk px-2 py-1.5">
            <span className="block text-[11px] text-muted">{key}</span>
            <span className="num text-[13px] font-[650]">{total}</span>
          </span>
        ))}
      </div>
    ),
  },
  {
    icon: Users,
    title: "Contas da barbearia",
    text: "Aluguel, luz, lâminas: quem pagou e quem deve a quem.",
    shared: true,
    visual: (
      <div className="flex items-baseline justify-between gap-3 bg-shared-soft px-3 py-2">
        <span className="text-[13px] text-shared-text">Você deve ao Diego</span>
        <span className="display num text-[22px] leading-none text-neg">R$ 85,00</span>
      </div>
    ),
  },
  { icon: EyeOff, title: "Só você vê", text: "Seu sócio vê o seu nome, nunca o seu caixa." },
  { icon: Undo2, title: "Desfazer", text: "Errou? Cada mudança fica no histórico e volta com um toque." },
];

function Features() {
  return (
    <Screen id="recursos" label="features-title" cut="light">
      <div className="flex flex-col gap-10">
        <CutHeading id="features-title" className={cn(h2, "max-w-[16ch]")}>
          O fechamento confere com a gaveta
        </CutHeading>
        <ul className="grid grid-cols-1 border-t border-l border-rule sm:grid-cols-2">
          {FEATURES.map(({ icon: Icon, title, text, shared, visual }) => (
            <li key={title} className="flex flex-col gap-3 border-r border-b border-rule p-5 sm:p-7">
              <Icon className={cn("size-7", shared ? "text-shared-text" : "text-accent-text")} strokeWidth={1.8} aria-hidden />
              <h3 className={cn("display text-[25px] leading-none uppercase", shared && "text-shared-text")}>{title}</h3>
              <p className="text-[14.5px] leading-snug text-muted">{text}</p>
              {visual && (
                <div className="mt-auto pt-2" aria-hidden>
                  {visual}
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </Screen>
  );
}

// ─────────────────────────────── 6. FAQ ───────────────────────────────

const FAQ = [
  ["Meu sócio consegue ver quanto eu fiz?", "Não. Atendimentos, clientes e totais são só seus."],
  ["Precisa instalar alguma coisa?", "Não. Abre no navegador e, se quiser, vira app na tela inicial. O bot usa o Telegram que você já tem."],
  ["E se eu lançar errado?", "Corrija no app ou use o Desfazer, ali na hora ou depois."],
  ["Como entra o meu sócio?", "Pelo link de convite da tela da barbearia. Vale 7 dias e funciona uma vez."],
];

function Faq() {
  return (
    <Screen id="perguntas" label="faq-title" cut="light">
      <div className="grid gap-10 md:grid-cols-[1fr_1.4fr] md:gap-16">
        <CutHeading id="faq-title" className={h2}>
          Perguntas de quem divide a barbearia
        </CutHeading>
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

// ─────────────────────────────── 7. Close ───────────────────────────────

function Close() {
  return (
    <Screen id="comecar" label="close-title" cut="dark" className="bg-ink text-bg">
      <div className="flex flex-col items-start gap-8">
        <CutHeading id="close-title" className="display max-w-[12ch] text-[clamp(3.2rem,11vw,8.6rem)] leading-[0.88] uppercase">
          Abra o caixa da sua barbearia
        </CutHeading>
        <ol className="flex flex-col gap-3 text-[16px] text-bg/85 sm:flex-row sm:gap-8">
          {["Crie a conta", "Convide o sócio", "Lance o primeiro corte"].map((s, i) => (
            <li key={s} className="flex items-center gap-3">
              <span className="display grid size-9 place-items-center border border-bg/40 text-[18px]">{i + 1}</span>
              {s}
            </li>
          ))}
        </ol>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Primary className="w-full sm:w-auto" />
          <DemoButton variant="accent" className="pole-btn min-h-14 justify-center rounded-none! border border-bg/30 bg-transparent px-6 text-[16px] text-bg hover:bg-bg/10" />
        </div>
      </div>
    </Screen>
  );
}

export function LandingPage() {
  useTheme();
  const { status } = useAuth();
  const signedIn = status === "authenticated";
  const [intro, setIntro] = useState(shouldPlayIntro);
  const [ready, setReady] = useState(!intro);
  const onIntroDone = useCallback(() => {
    setIntro(false);
    setReady(true);
  }, []);
  return (
    <>
      {intro && <IntroCut onDone={onIntroDone} />}
      <ScissorsCursor />
      <SectionRail show={ready} />
      <SideClipper show={ready} />
      <div id="landing" className="min-h-dvh bg-bg text-ink">
        <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:bg-ink focus:px-3 focus:py-2 focus:text-bg">
          Pular para o conteúdo
        </a>
        <header className="sticky top-0 z-30 border-b border-rule bg-bg pt-[env(safe-area-inset-top)]">
          <div className={cn(wrap, "flex h-16 items-center gap-3")}>
            <Link to="/" aria-label={`${APP_NAME}, início`} className="min-w-0">
              <Brand />
            </Link>
            <nav aria-label="Seções" className="ml-8 hidden items-center gap-1 lg:flex">
              {[
                ["#telegram", "Telegram"],
                ["#no-app", "No app"],
                ["#relatorios", "Relatórios"],
                ["#perguntas", "Perguntas"],
              ].map(([href, label]) => (
                <a key={href} href={href} className="px-3 py-2 text-[14.5px] font-[560] text-muted underline-offset-[6px] transition-colors hover:text-ink hover:underline">
                  {label}
                </a>
              ))}
            </nav>
            <div className="ml-auto flex items-center gap-2">
              <ThemeToggle className="size-12 rounded-none!" />
              <CutLink to={signedIn ? "/hoje" : "/login"} className="inline-flex min-h-12 items-center px-4 text-[15px] font-[600] text-ink transition-colors hover:bg-sunk">
                {signedIn ? "Abrir o app" : "Entrar"}
              </CutLink>
            </div>
          </div>
        </header>

        <main id="conteudo">
          <Hero ready={ready} />
          <Telegram />
          <ThreeTaps />
          <Reports />
          <Features />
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
    </>
  );
}
