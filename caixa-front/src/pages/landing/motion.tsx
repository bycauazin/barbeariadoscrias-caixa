import { type CSSProperties, Fragment, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import clipperImage from "./barber-clipper.webp";
import { TIP, hasFinePointer, markIntroPlayed, prefersReducedMotion, setOpen } from "./cut";
import { Scissors } from "./scissors";

/*
 * The landing's motion, all on one idea: scissors cutting a dotted line. Chosen by the client from the
 * showcase (docs/prototipos/animacoes-landing.html): C2 cursor, E2 intro, T3 page cut, R3 headings,
 * B1 buttons (landing.css) and the cut between sections (like the Cacau coin).
 * Phone and computer:
 * - ScissorsCursor: mouse only. On touch screens, TapSnip closes a small pair of scissors where the finger taps.
 * - Everything else is the same on both.
 * Under prefers-reduced-motion nothing moves: no intro, no cursor, headings and lines shown complete.
 */

const tipTransform = (x: number, y: number, rad: number) =>
  `translate3d(${x}px, ${y}px, 0) rotate(${rad}rad) translate(${-TIP.x * 100}%, ${-TIP.y * 100}%)`;

// ─────────────────────────── E2 · Intro: the screen is cut in two ───────────────────────────

/** Ink halves with the name; scissors run along the dotted line between them, then the halves part. A tap or key skips. */
export function IntroCut({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<"cut" | "part">("cut");

  useEffect(() => {
    markIntroPlayed();
    // The intro opens on the top of the page: a reload must not put the reader back halfway down, where the
    // headings would already have played.
    const restore = history.scrollRestoration;
    history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
    document.documentElement.classList.add("intro-lock");
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      document.documentElement.classList.remove("intro-lock");
      onDone();
    };
    const timers = [window.setTimeout(() => setPhase("part"), 1300), window.setTimeout(finish, 2000)];
    const skip = (e: Event) => {
      if (e instanceof KeyboardEvent && ["Shift", "Control", "Alt", "Meta", "Tab"].includes(e.key)) return;
      timers.forEach(clearTimeout);
      setPhase("part");
      timers.push(window.setTimeout(finish, 650));
    };
    window.addEventListener("pointerdown", skip, { once: true });
    window.addEventListener("keydown", skip, { once: true });
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", skip);
      document.documentElement.classList.remove("intro-lock");
      history.scrollRestoration = restore;
    };
  }, [onDone]); // onDone is stable (useCallback in LandingPage)

  return (
    <div className="intro-cut" data-phase={phase} aria-hidden="true">
      <div className="intro-half intro-top">
        <span className="display">Barbearia dos Crias</span>
      </div>
      <div className="intro-half intro-bottom">
        <span>Caixa dos sócios</span>
      </div>
      <div className="intro-line">
        <span className="cut-dots" />
        <span className="cut-slit" />
        <span className="intro-track">
          <Scissors snip className="intro-sc" />
        </span>
      </div>
    </div>
  );
}

// ─────────────────────────── Scissors crossing a section line (like the Cacau coin) ───────────────────────────

const rnd = (i: number, n: number) => {
  const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
  return v - Math.floor(v);
};
/** Hair clippings thrown off as the scissors pass: where, how far, tilt, size, lag. Fixed values, the same on every visit. */
const CLIPS = Array.from({ length: 20 }, (_, i) => {
  const up = rnd(i, 1) < 0.35;
  return {
    x: Math.min(0.97, Math.max(0.03, (i + 0.5) / 20 + (rnd(i, 2) - 0.5) * 0.04)),
    dx: Math.round((rnd(i, 3) - 0.5) * 50),
    dy: Math.round(up ? -(16 + rnd(i, 4) * 34) : 30 + rnd(i, 4) * 70),
    tilt: Math.round((rnd(i, 5) - 0.5) * 220),
    len: 7 + Math.round(rnd(i, 6) * 9),
    lag: (rnd(i, 7) * 0.1).toFixed(2),
  };
});

/**
 * The dotted line on top of a section. As soon as it rises above the lowest fifth of the screen (before it
 * gets to the middle, so nobody waits for it on a phone), scissors cross it from left to right, leave the cut in red and throw off clippings that jump or fall and fade. Again when you come
 * back to it, at most every 5 s. Put it inside a `relative` section.
 */
export function CutRun({ className, tone = "light" }: { className?: string; tone?: "light" | "dark" }) {
  const ref = useRef<HTMLDivElement>(null);
  const [run, setRun] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return undefined;
    let last = -Infinity;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting || performance.now() - last < 5000) return;
        last = performance.now();
        setRun((n) => n + 1);
      },
      { rootMargin: "0px 0px -22% 0px", threshold: 0 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={cn("cut-run", run > 0 && "is-running", tone === "dark" && "cut-run-dark", className)} aria-hidden="true">
      <span className="cut-dots" />
      <Fragment key={run}>
        <span className="cut-slit" />
        {run > 0 &&
          CLIPS.map((c) => (
            <span
              key={c.x}
              className="cut-clip"
              style={{ "--x": c.x, "--dx": `${c.dx}px`, "--dy": `${c.dy}px`, "--tilt": `${c.tilt}deg`, "--len": `${c.len}px`, "--lag": `${c.lag}s` } as CSSProperties}
            />
          ))}
        <span className="cut-track">
          <Scissors snip className="cut-sc" />
        </span>
      </Fragment>
    </div>
  );
}

// ─────────────────────────── C2 · Cursor (mouse) and tap snips (touch) ───────────────────────────

const TARGETS = "a, button, summary, [role='button'], label[for]";

/**
 * Mouse: the tip of the scissors is the pointer. They turn toward where the mouse goes, open wide over
 * something you can click and close on the click. Hidden over text fields and when the mouse leaves.
 * Touch: a small pair of scissors closes where the finger taps, and fades.
 */
export function ScissorsCursor() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const fine = hasFinePointer();
    const html = document.documentElement;

    // A real tap only: a finger that lands and lifts without moving. A touch that starts a scroll is
    // cancelled by the browser (pointercancel) or moves, and leaves no scissors.
    let touch: { x: number; y: number; t: number } | null = null;
    const onTouchDown = (e: PointerEvent) => {
      touch = e.pointerType === "mouse" ? null : { x: e.clientX, y: e.clientY, t: performance.now() };
    };
    const onTouchCancel = () => {
      touch = null;
    };
    const onTap = (e: PointerEvent) => {
      const start = touch;
      touch = null;
      if (e.pointerType === "mouse" || !start) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10 || performance.now() - start.t > 500) return;
      const el = document.createElement("div");
      el.className = "tap-snip";
      el.style.left = `${e.clientX}px`;
      el.style.top = `${e.clientY}px`;
      el.innerHTML = ref.current?.innerHTML ?? "";
      document.body.appendChild(el);
      window.setTimeout(() => el.remove(), 520);
    };
    window.addEventListener("pointerdown", onTouchDown, { passive: true });
    window.addEventListener("pointercancel", onTouchCancel, { passive: true });
    window.addEventListener("pointerup", onTap, { passive: true });
    const offTouch = () => {
      window.removeEventListener("pointerdown", onTouchDown);
      window.removeEventListener("pointercancel", onTouchCancel);
      window.removeEventListener("pointerup", onTap);
    };
    if (!fine) return offTouch;

    const sc = ref.current;
    if (!sc) return undefined;
    html.classList.add("sc-cursor");
    const m = { x: 0, y: 0, vx: 0, vy: 0, ang: -0.5, open: 10, down: false, has: false, el: null as Element | null };
    // The loop runs only while something moves (the mouse, the blades); when all is still it stops until the next event.
    let raf = 0;
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      if (m.has) {
        m.vx = e.clientX - m.x;
        m.vy = e.clientY - m.y;
      }
      m.x = e.clientX;
      m.y = e.clientY;
      m.el = e.target instanceof Element ? e.target : null; // what is under the mouse, without a hit test per frame
      m.has = true;
      wake();
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      m.down = true;
      wake();
    };
    const onUp = () => {
      m.down = false;
      wake();
    };
    const onLeave = () => {
      m.has = false;
      sc.dataset.shown = "false";
    };
    const frame = () => {
      raf = 0;
      if (!m.has) return;
      const el = m.el;
      const field = !!el?.closest("input, textarea, select, [contenteditable]");
      sc.dataset.shown = String(!!el && !field);
      const speed = Math.hypot(m.vx, m.vy);
      if (speed > 1.5) {
        let d = Math.atan2(m.vy, m.vx) - m.ang;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        m.ang += d * 0.14;
      }
      m.vx *= 0.8;
      m.vy *= 0.8;
      const over = !!el?.closest(TARGETS);
      const goal = m.down ? 1 : over ? 20 : 9;
      m.open += (goal - m.open) * 0.3;
      setOpen(sc, m.open);
      sc.style.transform = tipTransform(m.x, m.y, m.ang);
      if (speed > 0.3 || Math.abs(goal - m.open) > 0.05) raf = requestAnimationFrame(frame);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    document.documentElement.addEventListener("mouseleave", onLeave);
    return () => {
      cancelAnimationFrame(raf);
      html.classList.remove("sc-cursor");
      offTouch();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      document.documentElement.removeEventListener("mouseleave", onLeave);
    };
  }, []);
  return (
    <div ref={ref} className="sc-pointer" data-shown="false" aria-hidden="true">
      <Scissors />
    </div>
  );
}

// ─────────────────────────── R3 · Headings: two halves that meet ───────────────────────────

/**
 * A heading whose top and bottom halves slide in from opposite sides and join, with a red seam that
 * flashes. Plays once, when it reaches the screen (or when `play` turns true, for the hero). The text
 * is read once (the halves are hidden from screen readers). Shown whole if JavaScript or motion is off.
 */
export function CutHeading({ as: Tag = "h2", id, className, children, play }: { as?: "h1" | "h2"; id?: string; className?: string; children: ReactNode; play?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null);
  // The state lives on the element (data-state: rest | armed | in), set here, so a scroll never re-renders the page.
  // Layout effect: armed before the first paint, so a heading never shows whole and then jumps away.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return undefined;
    if (play !== undefined) {
      el.dataset.state = play ? "in" : "armed";
      return undefined;
    }
    if (el.dataset.state === "in") return undefined;
    // Every heading plays, also one already on screen when the page opens (it plays right away).
    el.dataset.state = "armed";
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        el.dataset.state = "in";
        io.disconnect();
      },
      { rootMargin: "0px 0px -15% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [play]);
  return (
    <Tag ref={ref} id={id} className={cn("cut-h", className)} data-state="rest">
      <span className="sr-only">{children}</span>
      <span className="cut-h-a" aria-hidden="true">
        {children}
      </span>
      <span className="cut-h-b" aria-hidden="true">
        {children}
      </span>
      <span className="cut-h-seam" aria-hidden="true" />
    </Tag>
  );
}

// ─────────────────────────── Left margin, computer only: a hair clipper going down the page as you scroll ───────────────────────────

const SIDE_ROOM = 64; // the margin left of the content needed for the line

/**
 * A dotted line down the left margin; the clipper sits where you are in the page (top: start, bottom:
 * end), sweeping the blade across the line as the page moves.
 * Only with a mouse and where the margin has room; never under reduced motion.
 */
export function SideClipper({ show }: { show: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [x, setX] = useState<number | null>(null);

  useEffect(() => {
    const pointer = window.matchMedia("(pointer: fine)");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fit = () => {
      const content = document.querySelector("#conteudo .landing-wrap");
      const left = content?.getBoundingClientRect().left ?? 0;
      setX(pointer.matches && !motion.matches && left >= SIDE_ROOM ? Math.round(left / 2) : null);
    };
    fit();
    window.addEventListener("resize", fit);
    pointer.addEventListener("change", fit);
    motion.addEventListener("change", fit);
    return () => {
      window.removeEventListener("resize", fit);
      pointer.removeEventListener("change", fit);
      motion.removeEventListener("change", fit);
    };
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || x === null) return undefined;
    let raf = 0;
    const place = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const distance = Math.max(0, Math.min(window.scrollY, max));
      const pass = distance / 28;
      const sweep = Math.sin(pass);
      el.style.setProperty("--p", String(max > 0 ? distance / max : 0));
      el.style.setProperty("--blade-sweep", `${sweep * 3}px`);
      el.style.setProperty("--clipper-angle", `${-7 + sweep * 9}deg`);
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(place);
    };
    place();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [x, show]);

  if (x === null || !show) return null;
  return (
    <div ref={ref} className="side-cut" style={{ left: x }} aria-hidden="true">
      <span className="side-cut-dots" />
      <span className="side-cut-slit" />
      <span className="side-cut-tool">
        <img className="clipper" src={clipperImage} alt="" draggable={false} />
      </span>
    </div>
  );
}
