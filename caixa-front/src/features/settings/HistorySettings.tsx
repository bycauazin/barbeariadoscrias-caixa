import { History, Undo2 } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { HelpTip } from "@/components/ui/Help";
import { PageHeader } from "@/components/ui/Layout";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { announceDataChanged } from "@/lib/history";
import { useApi } from "@/lib/use-api";
import type { HistoryItem, HistoryList, UndoAnswer } from "@/types/api";

const DAY = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "long" });
const TIME = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });

type Which = "me" | "shop" | "bills";
const SCOPES: readonly { key: Which; label: string; description: string }[] = [
  { key: "me", label: "Minhas", description: "Só você vê: seus atendimentos e clientes." },
  { key: "shop", label: "Da barbearia", description: "Os sócios veem: serviços, contas da barbearia e dados da barbearia. Só quem fez desfaz." },
  { key: "bills", label: "Mural", description: "Só as contas da barbearia: o que cada sócio lançou, pagou ou acertou. Os dois veem tudo; só o autor desfaz." },
];

/**
 * Configurações → Histórico, in two lists: my own actions (only I see them)
 * and the shop's (every partner sees them, with who did each one).
 * "Desfazer" puts back what that action changed; only its author can.
 * "Desfazer tudo a partir daqui" undoes it and my later ones, newest first.
 * When a later action changed the same thing, the API refuses and says which.
 */
export function HistorySettings() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tab = params.get("aba");
  const scope: Which = tab === "mural" ? "bills" : tab === "barbearia" ? "shop" : "me";
  const setScope = (next: Which) => setParams(next === "me" ? {} : { aba: next === "bills" ? "mural" : "barbearia" }, { replace: true });
  const { data, error, loading, reload } = useApi<HistoryList>(`/history?scope=${scope}`);
  const [confirm, setConfirm] = useState<{ action: HistoryItem; fromHere: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const actions = data ?? [];
  const activeFrom = (action: HistoryItem) => actions.filter((a) => a.canUndo && a.createdAt >= action.createdAt);

  async function run() {
    if (!confirm) return; // the dialog only confirms while open
    const { action, fromHere } = confirm;
    setBusy(true);
    try {
      const res = await api<UndoAnswer>(`/history/${action.id}/${fromHere ? "undo-from" : "undo"}`, { method: "POST" });
      const n = res.data.undone.length;
      toast.success(n > 1 ? `${n} ações desfeitas.` : "Desfeito. Tudo voltou como estava antes.");
      announceDataChanged();
      setConfirm(null);
      reload();
    } catch (err) {
      toast.error((err as Error).message);
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  }

  // Group by day, newest first.
  const days: { day: string; items: HistoryItem[] }[] = [];
  for (const a of actions) {
    const day = DAY.format(new Date(a.createdAt));
    let group = days.at(-1);
    if (group?.day !== day) days.push((group = { day, items: [] }));
    group.items.push(a);
  }

  const pending = confirm ? (confirm.fromHere ? activeFrom(confirm.action) : [confirm.action]) : [];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Histórico" description="Tudo o que foi lançado, editado ou excluído. Errou algo? Desfaça e tudo volta como estava." />

      <div className="flex items-center gap-1">
      <div role="tablist" aria-label="Qual histórico" className="flex w-fit gap-1 rounded-sm bg-sunk p-1">
        {SCOPES.map((s) => (
          <button
            key={s.key}
            type="button"
            role="tab"
            aria-selected={scope === s.key}
            onClick={() => setScope(s.key)}
            className={cn("min-h-11 rounded-sm px-4 text-[14px] transition-colors", scope === s.key ? "bg-paper font-[600] text-ink shadow-sm" : "text-muted hover:text-ink")}
          >
            {s.label}
          </button>
        ))}
      </div>
        <HelpTip about="esta aba" align="end">
          {SCOPES.find((s) => s.key === scope)?.description}
        </HelpTip>
      </div>

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !data ? (
        <Skeleton className="h-64" />
      ) : actions.length === 0 ? (
        <section className="sheet flex items-center gap-3 px-5 py-6 text-[14px] text-muted">
          <History className="size-5 text-accent-text" aria-hidden /> Nada por aqui ainda. As próximas ações vão aparecer nesta lista.
        </section>
      ) : (
        days.map(({ day, items }) => (
          <section key={day} className="sheet overflow-hidden">
            <p className="border-b border-rule bg-sunk/50 px-4 py-2 text-[12.5px] font-[580] text-muted first-letter:uppercase md:px-5">{day}</p>
            <ul className="divide-y divide-rule">
              {items.map((a) => {
                const undone = Boolean(a.undoneAt);
                const later = activeFrom(a).length;
                return (
                  <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 md:px-5">
                    <span className="num w-11 shrink-0 text-[12.5px] text-faint">{TIME.format(new Date(a.createdAt))}</span>
                    <span className={cn("min-w-0 flex-1 text-[14px]", undone && "text-faint line-through")}>
                      {a.summary}
                      {a.scope === "SHOP" && <span className="block text-[12.5px] text-faint">{a.author.isMe ? "Você" : a.author.name || "Ex-sócio"}</span>}
                    </span>
                    {undone ? (
                      <span className="rounded-full bg-sunk px-2.5 py-0.5 text-[12px] text-muted">desfeito</span>
                    ) : !a.canUndo ? null : (
                      <span className="flex shrink-0 items-center gap-1.5">
                        {later > 1 && (
                          <button
                            type="button"
                            onClick={() => setConfirm({ action: a, fromHere: true })}
                            className="min-h-10 rounded-full px-3 text-[13px] text-muted transition-colors hover:bg-sunk hover:text-ink"
                          >
                            tudo a partir daqui ({later})
                          </button>
                        )}
                        <Button variant="secondary" size="sm" onClick={() => setConfirm({ action: a, fromHere: false })}>
                          <Undo2 className="size-3.5" aria-hidden /> Desfazer
                        </Button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={run}
        loading={busy}
        confirmLabel={pending.length > 1 ? `Desfazer ${pending.length}` : "Desfazer"}
        title={pending.length > 1 ? `Desfazer ${pending.length} ações?` : "Desfazer esta ação?"}
        description={
          pending.length > 1
            ? `Volta tudo para antes de “${confirm?.action.summary}”, da mais nova para a mais antiga: ${pending.map((p) => `“${p.summary}”`).join(", ")}.`
            : `“${confirm?.action.summary}” volta a ser como era antes.`
        }
      />
    </div>
  );
}
