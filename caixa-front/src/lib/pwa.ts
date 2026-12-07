/**
 * Installable app (PWA): registers the service worker built by vite-plugin-pwa
 * (config in vite.config.ts). Production build only: `npm run dev` has none.
 *
 * With registerType "autoUpdate", a new version takes over and the page
 * reloads by itself. A flag kept for that reload lets the toast say "Atualizado".
 */
import { useEffect, useState } from "react";

const UPDATED_KEY = "caixa-pwa-updated";

/**
 * Chrome/Android fire "beforeinstallprompt" once, early, when the app can be
 * installed. It is kept here so a button can show the install prompt later
 * (Safari on iPhone never fires it: there it is Compartilhar → Tela de Início).
 */
/** Chrome's "beforeinstallprompt" event (not in the DOM types: Chromium only). */
type InstallPromptEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let deferredPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    notify();
  });
}

/** Opened as the installed app (home screen icon), not in the browser. */
export function isStandalone(): boolean {
  return window.matchMedia?.("(display-mode: standalone)").matches || (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** Which install steps to show: "ios", "android" or "desktop". */
export function platform(): "ios" | "android" | "desktop" {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

/** { canPrompt, install } — install() opens the browser's own "Instalar app" dialog. */
/**
 * Opened inside another app's browser (Instagram, Facebook, WhatsApp on Android, TikTok…): it cannot
 * install. The page has to be opened in Safari or Chrome first.
 */
export function isInAppBrowser(): boolean {
  return /Instagram|FBAN|FBAV|FB_IAB|WhatsApp|TikTok|musical_ly|Line\/|; wv\)/i.test(navigator.userAgent);
}

export function useInstallPrompt() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick((t) => t + 1);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  async function install() {
    const prompt = deferredPrompt;
    if (!prompt) return false;
    prompt.prompt();
    const { outcome } = await prompt.userChoice;
    deferredPrompt = null;
    notify();
    return outcome === "accepted";
  }
  return { canPrompt: Boolean(deferredPrompt), install };
}

export function startPwa() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  // The first install also "takes over" the page: only a replacement is an update.
  const hadWorker = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadWorker) return;
    try {
      sessionStorage.setItem(UPDATED_KEY, "1");
    } catch {
      // storage blocked: no notice, the update still happens
    }
  });
  import("virtual:pwa-register").then(({ registerSW }) => registerSW({ immediate: true }));
}

/** True once after the reload that brought a new version. */
export function takeUpdatedNotice(): boolean {
  try {
    if (sessionStorage.getItem(UPDATED_KEY) !== "1") return false;
    sessionStorage.removeItem(UPDATED_KEY);
    return true;
  } catch {
    return false;
  }
}
