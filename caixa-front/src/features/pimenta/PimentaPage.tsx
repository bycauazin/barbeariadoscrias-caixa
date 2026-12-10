import { ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { HelpTip } from "@/components/ui/Help";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/States";
import { NoShop } from "@/features/shop/NoShop";
import { clientCode, clientLabel } from "@/features/clients/client-identity";
import { formatBRL } from "@/lib/money";
import { useApi } from "@/lib/use-api";
import type { TabClientRow, TabOverview } from "@/types/api";
import { PepperBookIcon } from "./PepperIcon";
import { ClientSheet, EntrySheet } from "./PimentaSheets";

const dayMonth = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/** "desde 03/12 · há 4 dias", or "desde hoje". */
function sinceText(c: TabClientRow): string {
  if (!c.since || c.daysOpen === null) return "";
  if (c.daysOpen === 0) return "desde hoje";
  return `desde ${dayMonth(c.since)} · há ${c.daysOpen} ${c.daysOpen === 1 ? "dia" : "dias"}`;
}

/**
 * Livro da Pimenta: the barber's own fiado book (the old notebook with a
 * chili pepper on the cover). Who owes, how much and since when, most owed
 * first. A client opens their page (`?cliente=<id>`): every fiado and
 * payment, "Recebi" and "Anotar mais". Only the barber's own book: the API
 * filters by the session's user; another partner never sees it.
 */
export function PimentaPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const book = useApi<TabOverview>(user?.shop ? "/pimenta" : null);
  const [adding, setAdding] = useState(false);
  if (!user?.shop) return <NoShop />;

  const open = params.get("cliente");
  const openClient = (id: string | null) => setParams(id ? { cliente: id } : {}, { replace: true });
  const data = book.data;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="label">Seu caderninho de fiado</p>
            <h1 className="display flex items-center gap-2 text-[30px] sm:text-[34px]">
              <PepperBookIcon className="size-9 shrink-0 text-accent" aria-hidden /> Livro da Pimenta
              <HelpTip about="Livro da Pimenta">
                Quem ficou te devendo. Ao lançar um atendimento, toque em “Fiado” se o cliente pagou só uma parte (ou nada): o resto vem para cá. Quando ele
                pagar, toque nele e em “Recebi”: o dinheiro entra no seu caixa do dia em que ele pagou. Só você vê o seu livro.
              </HelpTip>
            </h1>
          </div>
        </div>

        <div className="sheet flex flex-col gap-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
            <div className="min-w-0">
              <span className="label block">Te devem</span>
              <span className="display num block text-[48px] leading-none whitespace-nowrap text-neg sm:text-[56px]">{data ? formatBRL(data.totalCents) : "—"}</span>
            </div>
            <span className="pb-1 text-[14px] text-muted">
              {data ? (data.clients.length === 0 ? "ninguém" : `${data.clients.length} ${data.clients.length === 1 ? "cliente" : "clientes"}`) : ""}
            </span>
          </div>
          <Button size="lg" variant="secondary" className="w-full justify-center" onClick={() => setAdding(true)}>
            <Plus className="size-5" aria-hidden /> Anotar fiado
          </Button>
        </div>
      </div>

      {book.error ? (
        <ErrorState error={book.error} onRetry={book.reload} />
      ) : !data ? (
        <Skeleton className="h-48" />
      ) : data.clients.length === 0 ? (
        <EmptyState
          icon={PepperBookIcon}
          title="Ninguém te deve"
          description="Se um cliente pagar só uma parte (ou nada), toque em “Fiado” ao lançar o atendimento. Fiado antigo, do caderno, entra em “Anotar fiado”."
        />
      ) : (
        <section aria-labelledby="who-owes" className="flex flex-col gap-2">
          <h2 id="who-owes" className="label">
            Quem deve
          </h2>
          <ul className="sheet divide-y divide-rule">
            {data.clients.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => openClient(c.id)} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-sunk/60 sm:px-5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sunk text-[14px] font-[650] text-ink-2" aria-hidden>
                    {c.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-[580]">{clientLabel(c)}</span>
                    <span className="block truncate text-[13px] text-muted">
                      {clientCode(c.number)} · {sinceText(c)}
                      {c.paidCents > 0 && ` · já pagou ${formatBRL(c.paidCents)}`}
                    </span>
                  </span>
                  <span className="num shrink-0 text-[16px] font-[650] text-neg">{formatBRL(c.balanceCents)}</span>
                  <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {open && <ClientSheet clientId={open} onClose={() => openClient(null)} onChanged={book.reload} />}
      {adding && (
        <EntrySheet
          onClose={() => setAdding(false)}
          onSaved={(clientId) => {
            setAdding(false);
            void book.reload();
            openClient(clientId);
          }}
        />
      )}
    </div>
  );
}
