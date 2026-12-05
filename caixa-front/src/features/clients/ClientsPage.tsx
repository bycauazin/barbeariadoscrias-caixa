import { Search, UserRound, Users } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Input } from "@/components/ui/Field";
import { Badge, PageHeader } from "@/components/ui/Layout";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/States";
import { NoShop } from "@/features/shop/NoShop";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { useApi } from "@/lib/use-api";
import type { ClientList } from "@/types/api";

type Sort = "recent" | "spent" | "visits";
const FILTERS = [
  { key: "todos", label: "Todos" },
  { key: "sumidos", label: "Sumidos" },
] as const;

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/**
 * Clientes (individual): the barber's own clients, with visits, total spent
 * and the last visit. "Sumidos" = no visit for more than 30 days. Clients
 * come from the name typed when launching an appointment.
 */
export function ClientsPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const filter = params.get("filtro") === "sumidos" ? "sumidos" : "todos";
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("recent");
  const { data, error, reload } = useApi<ClientList>(user?.shop ? "/clients" : null);
  if (!user?.shop) return <NoShop />;

  const all = data ?? [];
  const goneCount = all.filter((c) => c.gone).length;
  const rows = all
    .filter((c) => (filter === "sumidos" ? c.gone : true))
    .filter((c) => !search || fold(c.name).includes(fold(search)))
    .sort((a, b) => (sort === "spent" ? b.totalCents - a.totalCents : sort === "visits" ? b.visits - a.visits : (b.lastVisit ?? "").localeCompare(a.lastVisit ?? "")));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Clientes" description="Seus clientes: quem você atendeu com nome. Só você vê esta lista; o sócio tem a dele." />

      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Filtro" className="flex gap-1 rounded-sm bg-sunk p-1">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={filter === f.key}
              onClick={() => setParams(f.key === "todos" ? {} : { filtro: f.key }, { replace: true })}
              className={cn("min-h-11 rounded-sm px-3.5 text-[14px] transition-colors", filter === f.key ? "bg-paper font-[620] text-ink shadow-sm" : "text-muted hover:text-ink")}
            >
              {f.label}
              {f.key === "sumidos" && goneCount > 0 && <span className="num ml-1.5 text-[12.5px] text-muted">{goneCount}</span>}
            </button>
          ))}
        </div>
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden />
          <Input aria-label="Buscar cliente" placeholder="Buscar pelo nome" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <select
          aria-label="Ordenar"
          value={sort}
          onChange={(e) => setSort(e.target.value as Sort)}
          className="min-h-11 rounded-sm border border-field bg-paper-2 px-3 text-[14px]"
        >
          <option value="recent">Última visita</option>
          <option value="spent">Mais gastou</option>
          <option value="visits">Mais visitas</option>
        </select>
      </div>

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? (
        <Skeleton className="h-64" />
      ) : all.length === 0 ? (
        <EmptyState icon={Users} title="Nenhum cliente ainda" description="Ao lançar um atendimento, ponha o nome do cliente: ele aparece aqui com as visitas e o quanto gastou." />
      ) : rows.length === 0 ? (
        <p className="sheet px-5 py-6 text-[14px] text-muted">{filter === "sumidos" ? "Ninguém sumido: todos voltaram nos últimos 30 dias." : "Nenhum cliente com esse nome."}</p>
      ) : (
        <ul className="sheet divide-y divide-rule">
          {rows.map((c) => (
            <li key={c.id} className="flex min-h-16 items-center gap-3 px-4 py-3 sm:px-5">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sunk">
                <UserRound className="size-4 text-muted" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-[15px] font-[580]">
                  <span className="truncate">{c.name}</span>
                  {c.gone && <Badge tone="warning">sumido há {c.daysAway} dias</Badge>}
                </span>
                <span className="block text-[13px] text-muted">
                  {c.visits} {c.visits === 1 ? "visita" : "visitas"} · última {c.lastVisit ? formatDate(c.lastVisit) : "—"}
                </span>
              </span>
              <span className="num shrink-0 text-[16px] font-[620]">{formatBRL(c.totalCents)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
