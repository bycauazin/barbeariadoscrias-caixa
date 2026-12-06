import { ArrowLeft, CheckCheck, Mic, Paperclip, SendHorizontal } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/layout/Brand";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "./cut";

/*
 * The Telegram bot in a phone. It opens in the middle of a day's conversation and new messages keep
 * arriving: the barber's are typed letter by letter in the field below and then sent; the bot answers at
 * once (Salvar pressed on each draft); the old messages scroll up out of the screen. It runs only while the phone is on screen and the tab is visible. Under reduced motion the
 * conversation stands still.
 */

type Draft = { service: string; price: string; method: string };
type Item =
  | { id: number; kind: "me"; text: string; still?: boolean }
  | { id: number; kind: "bot"; text: ReactNode; still?: boolean }
  | { id: number; kind: "draft"; draft: Draft; pressed: boolean; still?: boolean };

/** One beat of the script and how long it stays before the next (ms). */
type Beat =
  | { kind: "me"; text: string; wait: number }
  | { kind: "draft"; draft: Draft; wait: number }
  | { kind: "press"; wait: number }
  | { kind: "bot"; text: ReactNode; wait: number };

// `wait` on a "me" beat is the pause after sending, before the bot's answer (the bot is quick).
const launch = (text: string, draft: Draft): Beat[] => [
  { kind: "me", text, wait: 300 },
  { kind: "draft", draft, wait: 900 },
  { kind: "press", wait: 260 },
  { kind: "bot", text: "Salvo no seu caixa.", wait: 1000 },
];

const SCRIPT: Beat[] = [
  ...launch("degradê 45 dinheiro", { service: "Degradê", price: "R$ 45,00", method: "Dinheiro" }),
  { kind: "me", text: "quanto fiz hoje?", wait: 300 },
  {
    kind: "bot",
    text: (
      <>
        Hoje: <b className="num font-[650]">R$ 485,00</b> em 9 atendimentos.
      </>
    ),
    wait: 1300,
  },
  ...launch("barba 30 débito", { service: "Barba", price: "R$ 30,00", method: "Débito" }),
  { kind: "me", text: "paguei a luz 180", wait: 300 },
  {
    kind: "bot",
    text: (
      <>
        Conta da barbearia: Luz, <b className="num font-[650]">R$ 180,00</b>. O Diego te deve <b className="num font-[650]">R$ 90,00</b>.
      </>
    ),
    wait: 1500,
  },
  ...launch("corte e barba 70 pix", { service: "Corte e barba", price: "R$ 70,00", method: "Pix" }),
];

/** Where the conversation already is when the phone first shows. */
const HISTORY: Item[] = [
  { id: -4, kind: "me", text: "disfarçado 50 pix", still: true },
  { id: -3, kind: "draft", draft: { service: "Disfarçado na máquina", price: "R$ 50,00", method: "Pix" }, pressed: true, still: true },
  { id: -2, kind: "bot", text: "Salvo no seu caixa.", still: true },
];

const KEEP = 9; // messages kept; older ones have scrolled off the screen anyway

/** Which step (Escreva, Confira, Salvar) a beat shows, for the list beside the phone (typing is Escreva). */
function stepOf(beat: Beat | undefined): number | undefined {
  if (beat?.kind === "draft") return 1;
  if (beat?.kind === "press") return 2;
  return undefined;
}

/** A typing rhythm that is not a metronome: 45 to 110 ms a letter, a bit longer after a space. */
const letterDelay = (n: number, text: string) => 45 + ((n * 37) % 50) + (text[n - 1] === " " ? 70 : 0);

/** A clock for the screen: the history sits a little before 14:32, new messages land at 14:32 onward. */
const clock = (id: number) => (id < 0 ? `14:${29 + id}` : `14:${32 + (Math.floor(id / 3) % 27)}`);

function Bubble({ me, still, id, children }: { me?: boolean; still?: boolean; id: number; children: ReactNode }) {
  return (
    <div className={cn("tg-bubble", me ? "tg-me" : "tg-bot", !still && "chat-in")}>
      {children}
      <span className="tg-time">
        {clock(id)}
        {me && <CheckCheck className="size-3.5" aria-hidden />}
      </span>
    </div>
  );
}

function DraftCard({ draft, pressed, still, id }: { draft: Draft; pressed: boolean; still?: boolean; id: number }) {
  return (
    <div className={cn("tg-draft", !still && "chat-in")}>
      <div className="tg-bubble tg-bot">
        <span className="block text-[11.5px] font-[620] uppercase tracking-[0.06em] text-accent-text">Confere?</span>
        <span className="mt-0.5 block text-[14px] font-[650]">{draft.service}</span>
        <span className="mt-1 flex items-baseline justify-between gap-3">
          <span className="num text-[17px] font-[700]">{draft.price}</span>
          <span className="tg-chip">{draft.method}</span>
        </span>
        <span className="tg-time">{clock(id)}</span>
      </div>
      <div className="tg-keys">
        <span className={cn("tg-key tg-key-main", pressed && "is-done", pressed && !still && "tg-press")}>{pressed ? "✓ Salvo" : "Salvar"}</span>
        <span className="tg-key">Editar</span>
        <span className="tg-key">Cancelar</span>
      </div>
    </div>
  );
}

/** `onStep` gets 0, 1 or 2 while the chat shows Escreva, Confira or Salvar (undefined otherwise); keep it stable. */
export function TelegramPhone({ onStep, className }: { onStep?: (step: number | undefined) => void; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<Item[]>(HISTORY);
  const [at, setAt] = useState(-1); // index in SCRIPT of the beat on screen (-1: none yet)
  const [live, setLive] = useState(false);
  const [typed, setTyped] = useState(""); // what the barber is typing in the field, before sending
  const idRef = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return undefined;
    let seen = false;
    const update = () => setLive(seen && document.visibilityState === "visible");
    const io = new IntersectionObserver(
      ([e]) => {
        seen = !!e?.isIntersecting;
        update();
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  // Next beat after the current one's wait. A message of the barber's is typed first, letter by letter.
  useEffect(() => {
    if (!live) return undefined;
    const i = (at + 1) % SCRIPT.length;
    const beat = SCRIPT[i]!;
    const apply = () => {
      const id = ++idRef.current;
      if (beat.kind === "me" || beat.kind === "bot") setItems((list) => [...list, { id, kind: beat.kind, text: beat.text } as Item].slice(-KEEP));
      if (beat.kind === "draft") setItems((list) => [...list, { id, kind: "draft" as const, draft: beat.draft, pressed: false }].slice(-KEEP));
      if (beat.kind === "press") setItems((list) => list.map((it, n) => (n === list.length - 1 && it.kind === "draft" ? { ...it, pressed: true } : it)));
      setAt(i);
    };
    let t = 0;
    const typeFrom = (n: number) => {
      if (beat.kind !== "me") return;
      setTyped(beat.text.slice(0, n));
      if (n < beat.text.length) t = window.setTimeout(() => typeFrom(n + 1), letterDelay(n + 1, beat.text));
      else
        t = window.setTimeout(() => {
          setTyped("");
          apply();
        }, 320); // a beat before tapping send
    };
    t = window.setTimeout(() => (beat.kind === "me" ? typeFrom(1) : apply()), at < 0 ? 400 : SCRIPT[at]!.wait);
    return () => window.clearTimeout(t);
  }, [at, live]);

  useEffect(() => {
    onStep?.(typed ? 0 : at < 0 ? undefined : stepOf(SCRIPT[at]));
  }, [at, typed, onStep]);

  return (
    <div ref={ref} className={cn("tg-phone", className)} aria-hidden="true">
      <div className="tg-screen">
        <div className="tg-status">
          <span className="num">9:41</span>
          <span className="tg-island" />
          <span className="flex items-center gap-1">
            <i className="tg-signal" />
            <i className="tg-battery" />
          </span>
        </div>
        <div className="tg-head">
          <ArrowLeft className="size-4 shrink-0 text-muted" />
          <span className="tg-avatar">
            <BrandMark className="h-5" />
          </span>
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-[14px] font-[650]">Caixa dos Crias</span>
            <span className="text-[11.5px] text-muted">bot</span>
          </span>
        </div>

        <div className="tg-chat">
          {items.map((it) =>
            it.kind === "draft" ? (
              <DraftCard key={it.id} id={it.id} draft={it.draft} pressed={it.pressed} still={it.still} />
            ) : (
              <Bubble key={it.id} id={it.id} me={it.kind === "me"} still={it.still}>
                {it.text}
              </Bubble>
            ),
          )}
        </div>

        <div className="tg-input">
          <span className="tg-field">
            <Paperclip className="size-4 shrink-0 text-muted" />
            {typed ? (
              <span className="flex-1 truncate text-[13px] text-ink">
                {typed}
                <span className="tg-caret" />
              </span>
            ) : (
              <span className="flex-1 text-[13px] text-muted">Mensagem</span>
            )}
          </span>
          <span className={cn("tg-send", typed && "is-on")}>{typed ? <SendHorizontal className="size-4" /> : <Mic className="size-4" />}</span>
        </div>
        <span className="tg-home" />
      </div>
    </div>
  );
}
