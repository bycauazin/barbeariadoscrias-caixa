import { useSyncExternalStore } from "react";

/**
 * Privacy mode ("olhinho"): amounts are hidden by default every time the app
 * opens, so the balance is not on screen when you only want to register
 * something. Revealing lasts while the tab is in use; after a few minutes
 * away (app in the background, phone locked) the values hide again.
 */

const VISIBLE_KEY = "caixa-values-visible";
const HIDE_AFTER_AWAY_MS = 2 * 60 * 1000;

function readVisible() {
  try {
    return sessionStorage.getItem(VISIBLE_KEY) === "1";
  } catch {
    return false;
  }
}

let hidden = !readVisible();
const listeners = new Set<() => void>();

export function valuesHidden(): boolean {
  return hidden;
}

export function setValuesHidden(next: boolean): void {
  if (next === hidden) return;
  hidden = next;
  try {
    if (hidden) sessionStorage.removeItem(VISIBLE_KEY);
    else sessionStorage.setItem(VISIBLE_KEY, "1");
  } catch {
    // blocked storage: the choice just lasts until reload
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePrivacy(): [boolean, (hidden: boolean) => void] {
  const value = useSyncExternalStore(subscribe, valuesHidden, () => true);
  return [value, setValuesHidden];
}

// Hide again after some time away from the app.
if (typeof document !== "undefined") {
  let awaySince: number | null = null;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") awaySince = Date.now();
    else if (awaySince && Date.now() - awaySince > HIDE_AFTER_AWAY_MS) setValuesHidden(true);
  });
}
