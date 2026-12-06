import { useCallback } from "react";
import { useNavigate } from "react-router";

/* Helpers of the landing's motion (motion.tsx): the scissors' geometry, the intro flag and the page cut (T3). */

/** Where the tip is, as a fraction of the drawing's width and height (for transforms that pin the tip). */
export const TIP = { x: 118 / 120, y: 27.4 / 60 } as const;

const turn = (deg: number) => `translate(60px, 30px) rotate(${deg}deg) translate(-60px, -30px)`;

/** Opens the scissors under `root` by `deg` degrees each side (1 = closed, about 18 = wide open). */
export function setOpen(root: Element | null, deg: number) {
  if (!root) return;
  const a = root.querySelector<SVGGElement>(".sc-a");
  const b = root.querySelector<SVGGElement>(".sc-b");
  if (a) a.style.transform = turn(-deg);
  if (b) b.style.transform = turn(deg);
}


export const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const hasFinePointer = () => typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches;

let introPlayed = false;

/**
 * Whether the intro should run: on every full load of the site (a reload plays it again), but not when
 * coming back to the landing from another page of the app. Never with reduced motion.
 */
export function shouldPlayIntro() {
  return !introPlayed && !prefersReducedMotion();
}

export function markIntroPlayed() {
  introPlayed = true;
}

// ─────────────────────────── T3 · Leaving the landing: the page is cut in two ───────────────────────────

/**
 * Navigate with a cut: a copy of the page as it is on screen (the 3D canvas copied as a picture) is split
 * in two halves above the next page; scissors cut along the middle and the halves part. Without motion, it
 * just navigates. The copy is plain markup outside React, removed at the end.
 */
export function useCutNavigate() {
  const navigate = useNavigate();
  return useCallback(
    (to: string) => {
      const page = document.getElementById("landing");
      if (!page || prefersReducedMotion()) {
        navigate(to);
        return;
      }
      const y = window.scrollY;
      window.dispatchEvent(new Event("crias:snapshot")); // the 3D pole draws a frame now, to be copied in this same task
      const canvases = [...page.querySelectorAll("canvas")];
      const overlay = document.createElement("div");
      overlay.className = "page-cut";
      overlay.setAttribute("aria-hidden", "true");
      const half = (clip: string) => {
        const box = document.createElement("div");
        box.className = "page-cut-half";
        box.style.clipPath = clip;
        const copy = page.cloneNode(true) as HTMLElement;
        copy.removeAttribute("id");
        copy.classList.add("page-cut-copy"); // landing.css: no animation replays in the copy
        // ids go (no duplicate landmarks), except inside SVGs: their url(#…) fills (the pole's stripes) need them.
        copy.querySelectorAll("[id]").forEach((n) => {
          if (!(n instanceof SVGElement)) n.removeAttribute("id");
        });
        copy.querySelectorAll("canvas").forEach((c, i) => {
          const img = document.createElement("img");
          try {
            img.src = canvases[i]?.toDataURL() ?? "";
          } catch {
            /* a canvas that cannot be read stays empty */
          }
          img.className = c.className;
          img.alt = "";
          c.replaceWith(img);
        });
        const header = copy.querySelector<HTMLElement>("header");
        if (header) header.style.transform = `translateY(${y}px)`; // sticky: keep it where it is on screen
        copy.style.cssText = `position:absolute;left:0;top:${-y}px;width:${page.offsetWidth}px`;
        box.appendChild(copy);
        overlay.appendChild(box);
        return box;
      };
      const top = half("inset(0 0 50% 0)");
      const bottom = half("inset(50% 0 0 0)");
      const line = document.createElement("div");
      line.className = "page-cut-line";
      line.innerHTML = `<span class="cut-dots"></span><span class="cut-slit"></span><span class="page-cut-track">${document.querySelector(".sc-pointer")?.innerHTML ?? ""}</span>`;
      line.querySelector("svg")?.classList.add("snip");
      overlay.appendChild(line);
      document.body.appendChild(overlay);
      document.documentElement.classList.remove("sc-cursor");

      navigate(to);
      window.scrollTo({ top: 0, behavior: "instant" });
      const ease = "cubic-bezier(.76,0,.24,1)";
      window.setTimeout(() => {
        line.remove();
        const a = top.animate([{ transform: "none" }, { transform: "translateY(-55%) rotate(-1.5deg)" }], { duration: 650, easing: ease, fill: "forwards" });
        bottom.animate([{ transform: "none" }, { transform: "translateY(55%) rotate(1deg)" }], { duration: 650, easing: ease, fill: "forwards" });
        a.onfinish = () => overlay.remove();
      }, 620);
    },
    [navigate],
  );
}
