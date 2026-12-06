import { ChartColumn, CircleQuestionMark, House, LayoutGrid, type LucideIcon, Scissors, Send, Smartphone } from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "./cut";

/*
 * The section rail on the right (like the SectionRail of the client's other sites): one icon per section,
 * the current one marked (the marker slides to it), the name of each section shown as you reach it (and on
 * hover), a click goes there, and a bar at the bottom shows how much of the page has been read.
 * Computer only, where it fits beside the content; phones keep the whole width for the page.
 */

type RailStop = { id: string; label: string; icon: LucideIcon };

const RAIL: RailStop[] = [
  { id: "inicio", label: "Início", icon: House },
  { id: "telegram", label: "Pelo Telegram", icon: Send },
  { id: "no-app", label: "No app", icon: Smartphone },
  { id: "relatorios", label: "Relatórios", icon: ChartColumn },
  { id: "recursos", label: "Recursos", icon: LayoutGrid },
  { id: "perguntas", label: "Perguntas", icon: CircleQuestionMark },
  { id: "comecar", label: "Começar", icon: Scissors },
];

const ROOM = 76; // the rail and its margin, beside the content

export function SectionRail({ show }: { show: boolean }) {
  const [fits, setFits] = useState(false);
  const [active, setActive] = useState(0);
  const [told, setTold] = useState<number | null>(null); // the name shown for a moment on arriving at a section
  const barRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const fit = () => {
      const content = document.querySelector("#conteudo .landing-wrap") ?? document.querySelector("#landing header > div");
      const right = content?.getBoundingClientRect().right ?? window.innerWidth;
      setFits(window.matchMedia("(pointer: fine)").matches && window.innerWidth - right >= ROOM && window.innerHeight >= 560);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  useEffect(() => {
    if (!fits) return undefined;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const y = window.scrollY;
      if (barRef.current) barRef.current.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
      const line = window.innerHeight * 0.4;
      let current = 0;
      RAIL.forEach((s, i) => {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= line) current = i;
      });
      if (max > 0 && y >= max - 4) current = RAIL.length - 1;
      setActive(current);
    };
    const request = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    request();
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", request);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", request);
      window.removeEventListener("resize", request);
    };
  }, [fits]);

  // On arriving at a new section, its name shows for a moment beside the icon.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    const show = window.setTimeout(() => setTold(active), 0);
    const hide = window.setTimeout(() => setTold(null), 1700);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, [active]);

  if (!fits || !show) return null;

  const go = (i: number) => {
    const el = document.getElementById(RAIL[i]!.id);
    if (!el) return;
    window.scrollTo({ top: i === 0 ? 0 : el.getBoundingClientRect().top + window.scrollY - 64, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  };

  return (
    <nav className="rail" aria-label="Seções da página">
      <ul style={{ "--active": active } as CSSProperties}>
        <li className="rail-marker" aria-hidden="true" />
        {RAIL.map(({ id, label, icon: Icon }, i) => (
          <li key={id} style={{ "--i": i } as CSSProperties}>
            <button type="button" onClick={() => go(i)} aria-label={label} aria-current={i === active ? "location" : undefined} className={cn(i === active && "is-active")}>
              <Icon strokeWidth={1.8} aria-hidden />
            </button>
            <span className={cn("rail-tip", told === i && "is-told")}>{label}</span>
          </li>
        ))}
        <li className="rail-progress" aria-hidden="true">
          <span ref={barRef} />
        </li>
      </ul>
    </nav>
  );
}
