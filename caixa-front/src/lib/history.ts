/**
 * "Histórico" on the screen side. The API sends `X-History-Action` with the id
 * of each action that changed money data; the last one is kept for a few
 * seconds so the confirmation toast can offer "Desfazer". After an undo,
 * every screen reloads its data (useApi listens to `caixa:data-changed`).
 */
let recent: { id: string; at: number } | null = null;

/** Called by the API client when a response carries an action id. */
export function rememberAction(id: string): void {
  recent = { id, at: Date.now() };
}

/** The action just made (once), for the toast right after it. */
export function takeRecentAction(): string | null {
  if (!recent || Date.now() - recent.at > 4000) return null;
  const { id } = recent;
  recent = null;
  return id;
}

const EVENT = "caixa:data-changed";

export function announceDataChanged() {
  window.dispatchEvent(new Event(EVENT));
}

export function onDataChanged(listener: () => void): () => void {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
