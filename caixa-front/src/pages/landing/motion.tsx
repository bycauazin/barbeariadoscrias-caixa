import { type CSSProperties, Fragment, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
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
 * A hair clipper, blade down: a graphite body with a waist and a sheen, a band with the pole's stripes, the
 * switch and the taper lever, a steel blade with its comb, and the cord curling up. The comb's edge is the
 * bottom center (20, 86): that point sits on the line, and the clipper leans from there (landing.css).
 */
function Clipper() {
  return (
    <svg viewBox="0 -20 40 106" className="clipper" aria-hidden="true">
      <defs>
        <linearGradient id="clp-body" x1="0" x2="1">
          <stop offset="0" stopColor="#4a4743" />
          <stop offset="0.35" stopColor="#2a2826" />
          <stop offset="1" stopColor="#151413" />
        </linearGradient>
        <linearGradient id="clp-steel" x1="0" x2="1">
          <stop offset="0" stopColor="#f1efea" />
          <stop offset="0.5" stopColor="#b9b6ae" />
          <stop offset="1" stopColor="#8c8982" />
        </linearGradient>
        <pattern id="clp-pole" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
          <rect width="8" height="8" fill="#fffdf9" />
          <rect width="2" height="8" fill="#b3261e" />
          <rect x="4" width="2" height="8" fill="#1f4e79" />
        </pattern>
      </defs>
      <path className="clipper-cord" d="M20 4 C20 -4 27 -6 28 -12 C29 -17 25 -19 23 -20" />
      <path
        d="M12 11 C12 5 16 2 20 2 C24 2 28 5 28 11 L29 33 C29 40 27 44 27 50 C27 56 31 60 31 66 L31 75 L9 75 L9 66 C9 60 13 56 13 50 C13 44 11 40 11 33 Z"
        fill="url(#clp-body)"
        stroke="#0d0c0b"
        strokeWidth="0.8"
      />
      <path d="M14.5 9 C14.5 6 16.5 4.5 18 4.2 L16.5 46 C15.5 42 14 38 14 33 Z" fill="#fff" opacity="0.16" />
      <rect x="11.4" y="19" width="17.4" height="7" fill="url(#clp-pole)" stroke="#0d0c0b" strokeWidth="0.6" />
      <rect x="17" y="31" width="6" height="10" rx="2" fill="url(#clp-steel)" stroke="#0d0c0b" strokeWidth="0.5" />
      <path d="M29.5 57 L33.5 59 L33.5 64 L30.5 63" fill="url(#clp-steel)" stroke="#0d0c0b" strokeWidth="0.5" />
      <rect x="7.5" y="74" width="25" height="6" rx="1.2" fill="url(#clp-steel)" stroke="#6f6c66" strokeWidth="0.6" />
      <path className="clipper-teeth" d="M9 80 V86 M11.2 80 V86 M13.4 80 V86 M15.6 80 V86 M17.8 80 V86 M20 80 V86 M22.2 80 V86 M24.4 80 V86 M26.6 80 V86 M28.8 80 V86 M31 80 V86" />
    </svg>
  );
}

/**
 * A dotted line down the left margin; the clipper sits where you are in the page (top: start, bottom:
 * end), blade down, buzzing while the page scrolls, and the line above it is cut (red).
 * Only with a mouse and where the margin has room; never under reduced motion.
 */
export function SideClipper({ show }: { show: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [x, setX] = useState<number | null>(null);

  useEffect(() => {
    const fit = () => {
      const content = document.querySelector("#conteudo .landing-wrap");
      const left = content?.getBoundingClientRect().left ?? 0;
      setX(hasFinePointer() && !prefersReducedMotion() && left >= SIDE_ROOM ? Math.round(left / 2) : null);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || x === null) return undefined;
    let raf = 0;
    let idle = 0;
    const place = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      el.style.setProperty("--p", String(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(place);
      el.dataset.buzz = "true";
      window.clearTimeout(idle);
      idle = window.setTimeout(() => (el.dataset.buzz = "false"), 160);
    };
    place();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(idle);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [x, show]);

  if (x === null || !show) return null;
  return (
    <div ref={ref} className="side-cut" style={{ left: x }} data-buzz="false" aria-hidden="true">
      <span className="side-cut-dots" />
      <span className="side-cut-slit" />
      <span className="side-cut-tool">
        <Clipper />
      </span>
    </div>
  );
}
