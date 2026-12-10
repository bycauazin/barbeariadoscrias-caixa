import { ArrowLeft, ArrowRight, BookOpen, CircleHelp, Compass, Smartphone, X } from "lucide-react";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { cn } from "@/lib/cn";
import { isStandalone } from "@/lib/pwa";

/**
 * Guided tour (as in Cacau): it travels between the screens by itself and
 * lights one part at a time (the spotlight glides from one place to the next).
 * Targets are marked in the screens with data-tour="…"; a step without a
 * target (or whose target is not on screen) shows the card in the middle.
 */
type Step = { route?: string; target?: string; title: string; text: string };

const STEPS: readonly Step[] = [
  { title: "Bem-vindo à Barbearia dos Crias", text: "Um passeio rápido pelas telas, menos de um minuto." },
  { route: "/hoje", target: "nav", title: "Cinco telas e só", text: "Hoje, Resumo, Contas, Relatórios e Clientes. O dia a dia acontece quase todo em Hoje." },
  { route: "/hoje", target: "launch", title: "Lançar atendimento", text: "Serviço, forma de pagamento e Salvar. Três toques. O nome do cliente é opcional." },
  { route: "/hoje", target: "closing", title: "O fechamento do dia", text: "Quanto entrou em Pix, dinheiro, débito e crédito, para conferir com a gaveta e a conta. O total fica logo acima." },
  { route: "/resumo", target: "page", title: "Resumo", text: "Tudo num lugar só: seu dia, seu mês, o Livro da Pimenta e as contas da barbearia." },
  { route: "/pimenta", target: "page", title: "Livro da Pimenta", text: "O caderninho do fiado. Pagou só uma parte? Toque em “Fiado” ao lançar e o resto vem para cá. Quando ele pagar, “Recebi”." },
  { route: "/hoje", target: "privacy", title: "Valores escondidos", text: "O olhinho esconde ou mostra os valores, para ninguém espiar por cima do ombro." },
  { route: "/contas", target: "page", title: "Contas da barbearia", text: "Aluguel, luz, produtos: o que é dos sócios. Cada um marca o que pagou e o app mostra quem deve quanto." },
  { route: "/relatorios", target: "page", title: "Relatórios", text: "Seu lucro, faturamento, horários mais cheios e clientes que sumiram. Só os seus números." },
  { route: "/clientes", target: "page", title: "Clientes", text: "Quem vem, quantas vezes e quem não aparece há mais de 30 dias." },
  { route: "/configuracoes/servicos", target: "page", title: "Configurações", text: "No menu da sua conta (canto de cima): serviços e preços, contas fixas, o sócio, o Telegram e o Histórico para desfazer." },
  { target: "help", title: "Sempre por perto", text: "Este botão reabre o tour, o tutorial e os passos para instalar no celular. Bom trabalho!" },
];

const SEEN_KEY = "caixa-tour-seen";
function tourSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return true; // no storage: never auto-open
  }
}
function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    /* private mode */
  }
}

const TourContext = createContext<{ start: () => void }>({ start: () => {} });
export const useTour = () => useContext(TourContext);

/** The visible element for a data-tour key (desktop and phone may each have one). */
function findTarget(key: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${key}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

const PAD = 8;
type Rect = { top: number; left: number; width: number; height: number };

function TourOverlay({ index, onIndex, onClose }: { index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const step = STEPS[index] as Step;
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [rect, setRect] = useState<Rect | null>(null);
  const [searching, setSearching] = useState(true);
  const cardRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef<HTMLElement | null>(null);
  const indexRef = useRef(index);
  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  // Travel to the step's screen, wait for its target, bring it into view.
  useEffect(() => {
    let cancelled = false;
    targetRef.current = null;
    setSearching(true);
    if (step.route && !pathname.startsWith(step.route)) navigate(step.route);
    if (!step.target) {
      setRect(null);
      setSearching(false);
      return undefined;
    }
    const target = step.target;
    const started = performance.now();
    const look = () => {
      if (cancelled) return;
      // On a new screen, only search once the route has really changed (the old page is still mounted meanwhile).
      const onRoute = !step.route || window.location.pathname.startsWith(step.route);
      const el = onRoute ? findTarget(target) : null;
      if (el) {
        targetRef.current = el;
        el.scrollIntoView({ block: "center", behavior: "smooth" });
        setTimeout(() => {
          if (cancelled) return;
          const r = el.getBoundingClientRect();
          setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
          setSearching(false);
        }, 380);
      } else if (performance.now() - started < 3000) {
        requestAnimationFrame(look);
      } else {
        setRect(null);
        setSearching(false);
      }
    };
    look();
    return () => {
      cancelled = true;
    };
    // pathname deliberately left out: navigating must not restart the search
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  // Keep the spotlight glued to the target while scrolling/resizing.
  useEffect(() => {
    const follow = () => {
      let el = targetRef.current;
      if (!el) return;
      // The page re-mounts on navigation: look the target up again.
      if (!el.isConnected) {
        const key = STEPS[indexRef.current]?.target;
        el = key ? findTarget(key) : null;
        targetRef.current = el;
        if (!el) return;
      }
      const r = el.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    window.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("scroll", follow);
      window.removeEventListener("resize", follow);
    };
  }, []);

  // Keyboard: arrows move, Esc closes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") onIndex(Math.min(index + 1, STEPS.length - 1));
      if (e.key === "ArrowLeft") onIndex(Math.max(index - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, onIndex, onClose]);

  useEffect(() => {
    cardRef.current?.focus({ preventScroll: true });
  }, [index]);

  // Card placement: under or over the target on wide screens; docked on phones.
  const [cardPos, setCardPos] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const placeCard = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const ch = card.offsetHeight;
      const cw = card.offsetWidth;
      let top = (vh - ch) / 2;
      let left = (vw - cw) / 2;
      if (rect && vw < 640) {
        const targetLow = rect.top + rect.height / 2 > vh / 2;
        top = targetLow ? 16 : vh - ch - 88;
      } else if (rect) {
        const below = rect.top + rect.height + PAD + 14;
        top = below + ch < vh - 12 ? below : rect.top - PAD - 14 - ch;
        left = Math.min(Math.max(12, rect.left + rect.width / 2 - cw / 2), vw - cw - 12);
      }
      setCardPos({ top: Math.max(12, Math.min(top, vh - ch - 12)), left });
    };
    placeCard();
    window.addEventListener("resize", placeCard);
    return () => window.removeEventListener("resize", placeCard);
  }, [rect, index]);

  const last = index === STEPS.length - 1;
  const veil = "0 0 0 9999px rgb(10 9 8 / 0.66)";
  return (
    <div className="fixed inset-0 z-[70]" aria-live="polite">
      {/* Spotlight: a hole in the dark veil that glides between targets. */}
      <div
        className={cn("pointer-events-none fixed rounded-sm outline-2 outline-accent transition-[top,left,width,height,opacity] duration-500 ease-out-soft", searching && "opacity-80")}
        style={
          rect
            ? { top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2, boxShadow: veil }
            : { top: "50%", left: "50%", width: 0, height: 0, boxShadow: veil }
        }
        aria-hidden
      />
      {/* Clicks outside the card do nothing (the tour is in charge until closed). */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} aria-hidden />

      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        tabIndex={-1}
        className="fixed max-h-[calc(100dvh-24px)] w-[min(360px,calc(100vw-24px))] overflow-y-auto overscroll-contain rounded-sm border border-rule bg-paper p-5 text-ink shadow-[0_30px_80px_-20px_rgba(0,0,0,.6)] outline-none transition-[top,left,opacity] duration-500 ease-out-soft"
        style={cardPos ? { top: cardPos.top, left: cardPos.left } : { opacity: 0 }}
      >
        <div className="flex items-center justify-between gap-3">
          <span className="num text-[12px] font-[600] text-accent-text">
            {index + 1} de {STEPS.length}
          </span>
          <button type="button" onClick={onClose} className="grid size-12 place-items-center rounded-full text-muted hover:bg-sunk hover:text-ink" aria-label="Fechar o tour">
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <h2 id="tour-title" key={`h${index}`} className="mt-1 text-[18px] font-[650] tracking-[-0.01em] animate-[fade-up_320ms_ease]">
          {step.title}
        </h2>
        <p key={`p${index}`} className="mt-1.5 text-[14.5px] leading-relaxed text-ink-2 animate-[fade-up_380ms_ease]">
          {step.text}
        </p>
        <div className="mt-4 flex gap-1" aria-hidden>
          {STEPS.map((_, i) => (
            <span key={i} className={cn("h-1 rounded-full transition-all duration-300", i === index ? "w-5 bg-accent" : i < index ? "w-2 bg-accent/45" : "w-2 bg-rule")} />
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => (index > 0 ? onIndex(index - 1) : onClose())}
            className="inline-flex min-h-12 items-center gap-1.5 rounded-full px-3 text-[14px] font-[560] text-muted hover:bg-sunk hover:text-ink"
          >
            {index > 0 ? (
              <>
                <ArrowLeft className="size-4" aria-hidden /> Voltar
              </>
            ) : (
              "Agora não"
            )}
          </button>
          <button
            type="button"
            onClick={() => (last ? onClose() : onIndex(index + 1))}
            className="inline-flex min-h-12 items-center gap-1.5 rounded-full bg-accent px-5 text-[14px] font-[620] text-accent-ink transition hover:brightness-110"
          >
            {last ? "Concluir" : index === 0 ? "Começar" : "Próximo"} {!last && <ArrowRight className="size-4" aria-hidden />}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Opens the tour by itself once per browser, for a new account (`autoStart`). */
export function TourProvider({ children, autoStart = false }: { children: ReactNode; autoStart?: boolean }) {
  const [index, setIndex] = useState<number | null>(null);
  const start = useCallback(() => setIndex(0), []);
  const close = useCallback(() => {
    markSeen();
    setIndex(null);
  }, []);

  useEffect(() => {
    if (!autoStart || tourSeen()) return undefined;
    const t = setTimeout(() => setIndex(0), 900);
    return () => clearTimeout(t);
  }, [autoStart]);

  return (
    <TourContext.Provider value={{ start }}>
      {children}
      {index !== null && <TourOverlay index={index} onIndex={setIndex} onClose={close} />}
    </TourContext.Provider>
  );
}

/**
 * Floating help button on every screen (above the phone tab bar): the tour,
 * the full tutorial and, while not installed, the install steps.
 */
export function HelpLauncher() {
  const { start } = useTour();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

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

  const go = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  const items = [
    { icon: Compass, title: "Fazer o tour", detail: "Passeio guiado pelas telas", onSelect: go(start), accent: true },
    { icon: BookOpen, title: "Como usar", detail: "Tutorial completo", onSelect: go(() => navigate("/ajuda")) },
    ...(isStandalone() ? [] : [{ icon: Smartphone, title: "Instalar no celular", detail: "iPhone e Android", onSelect: go(() => navigate("/configuracoes/instalar")) }]),
  ];
  return (
    <div ref={ref} className="fixed right-4 bottom-[calc(76px+env(safe-area-inset-bottom))] z-40 md:right-6 md:bottom-6">
      {open && (
        <div role="menu" className="absolute right-0 bottom-14 w-[240px] rounded-sm border border-rule bg-paper p-1.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,.55)] animate-[fade-up_220ms_ease]">
          {items.map((item) => (
            <button key={item.title} type="button" role="menuitem" onClick={item.onSelect} className="flex min-h-12 w-full items-center gap-3 rounded-sm px-3 py-2 text-left text-[14px] transition-colors hover:bg-sunk">
              <item.icon className={cn("size-[18px] shrink-0", item.accent ? "text-accent-text" : "text-muted")} aria-hidden />
              <span>
                <span className="block font-[580]">{item.title}</span>
                <span className="block text-[12px] text-muted">{item.detail}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        data-tour="help"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Ajuda"
        title="Ajuda"
        className={cn(
          "grid size-12 place-items-center rounded-full bg-accent text-accent-ink shadow-[0_14px_35px_-8px_rgba(0,0,0,.45)] transition-transform duration-200 hover:-translate-y-0.5 active:scale-95",
          open && "rotate-12",
        )}
      >
        {open ? <X className="size-5" aria-hidden /> : <CircleHelp className="size-[22px]" aria-hidden />}
      </button>
    </div>
  );
}
