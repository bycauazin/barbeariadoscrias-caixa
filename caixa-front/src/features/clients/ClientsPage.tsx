import { Search, UserRound, Users } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useSearchParams } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import { Badge, PageHeader } from "@/components/ui/Layout";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { api, ApiError } from "@/lib/api";
import { NoShop } from "@/features/shop/NoShop";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { useApi } from "@/lib/use-api";
import type { ClientList } from "@/types/api";

type ClientRow = ClientList[number];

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
 * come from the name typed when launching an appointment. Tap one to fix
 * the name or to join two names of the same person ("Joao" and "João").
 */
export function ClientsPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const filter = params.get("filtro") === "sumidos" ? "sumidos" : "todos";
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("recent");
  const { data, error, reload } = useApi<ClientList>(user?.shop ? "/clients" : null);
  const [editing, setEditing] = useState<ClientRow | null>(null);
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
            <li key={c.id}>
              <button
                type="button"
                onClick={() => setEditing(c)}
                aria-label={`${c.name}: corrigir o nome ou juntar com outro`}
                className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-sunk/60 sm:px-5"
              >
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
              </button>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <ClientSheet
          client={editing}
          others={all.filter((c) => c.id !== editing.id)}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void reload();
          }}
        />
      )}
    </div>
  );
}

/**
 * Fix a client's name, or join it into another client (the same person typed
 * two ways): the visits move and one name goes away. Both are in the
 * Histórico, so "Desfazer" puts things back.
 */
function ClientSheet({ client, others, onClose, onSaved }: { client: ClientRow; others: ClientRow[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(client.name);
  const [intoId, setIntoId] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const into = others.find((o) => o.id === intoId);

  async function run(action: () => Promise<unknown>, success: string) {
    setSaving(true);
    setError(undefined);
    try {
      await action();
      toast.success(success);
      onSaved();
    } catch (caught) {
      const failure = caught as Error & Partial<Pick<ApiError, "code" | "fields">>;
      if (failure.code === "NAME_TAKEN" && failure.fields?.existingId) {
        // The same person under another name: offer to join instead.
        setIntoId(failure.fields.existingId);
        setError(failure.message);
      } else if (failure.fields?.name) setError(failure.fields.name);
      else toast.error(failure.message);
    } finally {
      setSaving(false);
    }
  }

  function rename(event: FormEvent) {
    event.preventDefault();
    const next = name.trim();
    if (!next || next === client.name) return onClose();
    void run(() => api(`/clients/${client.id}`, { method: "PATCH", body: { name: next } }), "Nome corrigido.");
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={client.name}
      description={`${client.visits} ${client.visits === 1 ? "visita" : "visitas"} · ${formatBRL(client.totalCents)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Fechar
          </Button>
          <Button type="submit" form="client-form" loading={saving} disabled={!name.trim()}>
            Salvar nome
          </Button>
        </>
      }
    >
      <form id="client-form" onSubmit={rename} className="flex flex-col gap-4">
        <Field label="Nome" error={error}>
          {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="off" />}
        </Field>
      </form>
      {others.length > 0 && (
        <section aria-labelledby="merge-title" className="mt-5 flex flex-col gap-2 border-t border-rule pt-4">
          <h3 id="merge-title" className="text-[13px] font-[600]">
            É a mesma pessoa que outro cliente?
          </h3>
          <p className="text-[13.5px] text-muted">Junte os dois: as visitas de “{client.name}” passam para o outro nome e “{client.name}” sai da lista.</p>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Juntar com" className="min-w-44 flex-1">
              {(p) => (
                <Select {...p} value={intoId} onChange={(e) => setIntoId(e.target.value)}>
                  <option value="">Escolha o cliente</option>
                  {others
                    .slice()
                    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
                    .map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                </Select>
              )}
            </Field>
            <Button
              variant="secondary"
              disabled={!into || saving}
              onClick={() => into && run(() => api(`/clients/${client.id}/merge`, { method: "POST", body: { intoId: into.id } }), `Juntado com “${into.name}”.`)}
              className="mb-px"
            >
              Juntar
            </Button>
          </div>
        </section>
      )}
    </Dialog>
  );
}
