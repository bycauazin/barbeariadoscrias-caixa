import { Undo2, X } from "lucide-react";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { announceDataChanged, takeRecentAction } from "@/lib/history";
import { takeUpdatedNotice } from "@/lib/pwa";

export type Toaster = { success: (message: string) => void; error: (message: string) => void };
type ToastType = "success" | "error";
type ToastItem = { id: number; type: ToastType; message: string; undoId: string | null; paused: boolean; leaving?: boolean; restart?: number };

const ToastContext = createContext<Toaster | null>(null);

const DURATION = { success: 3800, error: 6500, undo: 7000 };
const EXIT_MS = 200;

/** Check (or ×) drawn with a stroke animation inside a ring that pops in. */
function ToastMark({ type }: { type: ToastType }) {
  const error = type === "error";
  return (
    <span
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-full animate-[ring-pop_420ms_cubic-bezier(.34,1.56,.64,1)_both]",
        error ? "bg-late-soft text-late" : "bg-paid-soft text-paid",
      )}
      aria-hidden
    >
      <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        {error ? (
          <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" strokeDasharray="24" className="animate-[draw_380ms_200ms_cubic-bezier(.2,.8,.2,1)_both]" />
        ) : (
          <path d="M3.5 8.5l3 3 6-7" strokeDasharray="24" className="animate-[draw_380ms_200ms_cubic-bezier(.2,.8,.2,1)_both]" />
        )}
      </svg>
    </span>
  );
}

/**
 * Success / error feedback ("Saída registrada", "Cadastrado"…), announced to
 * screen readers. Pauses while hovered; a thin bar shows the time left.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const idRef = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const remove = useCallback((id: number) => {
    setToasts((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), EXIT_MS);
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
  }, []);

  const schedule = useCallback((id: number, ms: number) => timers.current.set(id, setTimeout(() => remove(id), ms)), [remove]);

  const push = useCallback(
    (type: ToastType, message: string, undoId: string | null = null) => {
      const id = ++idRef.current;
      setToasts((list) => [...list.slice(-2), { id, type, message, undoId, paused: false }]);
      schedule(id, undoId ? DURATION.undo : DURATION[type]);
    },
    [schedule],
  );

  // "Desfazer" in the toast of an action that changed money data (Histórico).
  const undo = useCallback(
    async (t: ToastItem) => {
      remove(t.id);
      try {
        await api(`/history/${t.undoId}/undo`, { method: "POST" });
        push("success", "Desfeito. Tudo voltou como estava antes.");
        announceDataChanged();
      } catch (error) {
        push("error", (error as Error).message); // api() throws ApiError (an Error)
      }
    },
    [push, remove],
  );

  // Hover pauses: simplest honest version — restart the full time on leave.
  const pause = (id: number) => {
    clearTimeout(timers.current.get(id));
    setToasts((list) => list.map((t) => (t.id === id ? { ...t, paused: true } : t)));
  };
  const resume = (t: ToastItem) => {
    setToasts((list) => list.map((x) => (x.id === t.id ? { ...x, paused: false, restart: (x.restart ?? 0) + 1 } : x)));
    schedule(t.id, t.undoId ? DURATION.undo : DURATION[t.type]);
  };

  // The app just reloaded into a new version (src/lib/pwa.ts).
  useEffect(() => {
    if (takeUpdatedNotice()) push("success", "Atualizado. Você está na versão mais nova do app.");
  }, [push]);

  const toast = useMemo<Toaster>(() => ({ success: (m) => push("success", m, takeRecentAction()), error: (m) => push("error", m) }), [push]);

  return (
    <ToastContext value={toast}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-24 z-[60] flex flex-col items-center gap-2 md:inset-x-auto md:right-6 md:bottom-6 md:items-end">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.type === "error" ? "alert" : "status"}
            onMouseEnter={() => pause(t.id)}
            onMouseLeave={() => resume(t)}
            className={cn(
              "pointer-events-auto relative flex w-full max-w-sm items-center gap-3 overflow-hidden rounded-sm border border-rule bg-paper py-3 pr-3 pl-3.5 text-ink shadow-lg",
              t.leaving ? "animate-[toast-out_200ms_ease-in_both]" : "animate-[toast-up_380ms_cubic-bezier(.2,.8,.2,1)_both]",
            )}
          >
            <ToastMark type={t.type} />
            <div className="min-w-0 flex-1">
              <p className={cn("text-[12px] font-[600]", t.type === "error" ? "text-late" : "text-paid")}>{t.type === "error" ? "Não deu certo" : "Feito"}</p>
              <p className="text-[13.5px] leading-snug">{t.message}</p>
            </div>
            {t.undoId && (
              <button
                onClick={() => undo(t)}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-rule-strong px-3 text-[13px] font-[580] text-ink transition-colors hover:border-accent hover:text-accent"
              >
                <Undo2 className="size-3.5" aria-hidden /> Desfazer
              </button>
            )}
            <button onClick={() => remove(t.id)} className="grid size-7 shrink-0 place-items-center rounded-full text-faint hover:bg-sunk hover:text-ink" aria-label="Fechar aviso">
              <X className="size-4" />
            </button>
            {/* time left */}
            <span
              key={t.restart ?? 0}
              className={cn("absolute bottom-0 left-0 h-[2px] w-full origin-left", t.type === "error" ? "bg-late/60" : "bg-accent/70")}
              style={{ animation: `drain ${t.undoId ? DURATION.undo : DURATION[t.type]}ms linear both`, animationPlayState: t.paused ? "paused" : "running" }}
              aria-hidden
            />
          </div>
        ))}
      </div>
    </ToastContext>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
