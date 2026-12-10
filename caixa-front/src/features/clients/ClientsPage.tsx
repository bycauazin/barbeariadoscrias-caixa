import { Plus, Search, UserRound, Users } from "lucide-react";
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
import { clientCode, formatPhone, matchesClient, namesakesOf } from "./client-identity";
import { NamesakesNote, WhatsAppLink } from "./ClientPicker";

type ClientRow = ClientList[number];

type Sort = "recent" | "spent" | "visits";
const FILTERS = [
  { key: "todos", label: "Todos" },
  { key: "sumidos", label: "Sumidos" },
] as const;

export function ClientsPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const filter = params.get("filtro") === "sumidos" ? "sumidos" : "todos";
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("recent");
  const { data, error, reload } = useApi<ClientList>(user?.shop ? "/clients" : null);
  const [editing, setEditing] = useState<ClientRow | "new" | null>(null);
  if (!user?.shop) return <NoShop />;

  const all = data ?? [];
  const goneCount = all.filter((c) => c.gone).length;
  const rows = all
    .filter((c) => (filter === "sumidos" ? c.gone : true))
    .filter((c) => matchesClient(c, search))
    .sort((a, b) => (sort === "spent" ? b.totalCents - a.totalCents : sort === "visits" ? b.visits - a.visits : (b.lastVisit ?? "").localeCompare(a.lastVisit ?? "")));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Clientes"
        description="Nome, como lembrar (da rua 10, irmão do Ian, o gordo) e WhatsApp. Só você vê esta lista."
        actions={<Button onClick={() => setEditing("new")}><Plus className="size-4" aria-hidden /> Novo cliente</Button>}
      />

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
          <Input aria-label="Buscar cliente" placeholder="Nome, apelido, rua ou código" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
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
        <EmptyState icon={Users} title="Nenhum cliente ainda" description="Toque em “Novo cliente” para cadastrar o primeiro." />
      ) : rows.length === 0 ? (
        <p className="sheet px-5 py-6 text-[14px] text-muted">{search ? "Nenhum cliente encontrado." : "Ninguém sumido: todos voltaram nos últimos 30 dias."}</p>
      ) : (
        <ul className="sheet divide-y divide-rule">
          {rows.map((c) => (
            <li key={c.id} className="flex items-center pr-1 sm:pr-2">
              <button
                type="button"
                onClick={() => setEditing(c)}
                aria-label={`${c.name}${c.note ? ` (${c.note})` : ""} ${clientCode(c.number)}: editar cadastro`}
                className="flex min-h-16 min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-sunk/60 sm:px-5"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sunk">
                  <UserRound className="size-4 text-muted" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-[15px] font-[580]">
                    <span className="truncate">{c.name}</span>
                    {c.gone && <Badge tone="warning">sumido há {c.daysAway} dias</Badge>}
                  </span>
                  {c.note && <span className="block truncate text-[13px] text-fg">{c.note}</span>}
                  <span className="block text-[13px] text-muted">
                    {clientCode(c.number)} · {c.visits} {c.visits === 1 ? "visita" : "visitas"}{c.lastVisit && ` · última ${formatDate(c.lastVisit)}`}
                  </span>
                </span>
                <span className="num shrink-0 text-[16px] font-[620]">{formatBRL(c.totalCents)}</span>
              </button>
              <WhatsAppLink client={c} />
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <ClientSheet
          client={editing === "new" ? null : editing}
          all={all}
          onClose={() => setEditing(null)}
          onSaved={() => {
            if (editing === "new") {
              setSearch("");
              setParams({}, { replace: true });
            }
            setEditing(null);
            void reload();
          }}
        />
      )}
    </div>
  );
}

/**
 * A client's card: name, "Como lembrar" and WhatsApp. Also joins it into
 * another client (the same person typed two ways): the visits move and one
 * name goes away. Everything is in the Histórico, so "Desfazer" puts it back.
 */
function ClientSheet({ client, all, onClose, onSaved }: { client: ClientRow | null; all: ClientRow[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({ name: client?.name ?? "", note: client?.note ?? "", phone: client?.phone ? formatPhone(client.phone) : "" });
  const [intoId, setIntoId] = useState("");
  const [errors, setErrors] = useState<{ name?: string; note?: string; phone?: string }>({});
  const [saving, setSaving] = useState(false);
  const others = client ? all.filter((o) => o.id !== client.id) : all;
  const into = others.find((o) => o.id === intoId);
  const namesakes = namesakesOf(others, form.name);

  async function run(action: () => Promise<unknown>, success: string) {
    setSaving(true);
    setErrors({});
    try {
      await action();
      toast.success(success);
      onSaved();
    } catch (caught) {
      const failure = caught as Error & Partial<Pick<ApiError, "code" | "fields">>;
      if (failure.fields && (failure.fields.name || failure.fields.note || failure.fields.phone)) setErrors({ name: failure.fields.name, note: failure.fields.note, phone: failure.fields.phone });
      else toast.error(failure.message);
    } finally {
      setSaving(false);
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const body = { name: form.name.trim(), note: form.note.trim(), phone: form.phone.trim() };
    if (!body.name || !body.note || saving) return;
    if (client && body.name === client.name && body.note === (client.note ?? "") && body.phone === (client.phone ? formatPhone(client.phone) : "")) return onClose();
    if (client) void run(() => api(`/clients/${client.id}`, { method: "PATCH", body }), "Cadastro atualizado.");
    else void run(() => api("/clients", { method: "POST", body }), "Cliente cadastrado.");
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={client ? `${client.name} ${clientCode(client.number)}` : "Novo cliente"}
      description={client ? `${client.visits} ${client.visits === 1 ? "visita" : "visitas"} · ${formatBRL(client.totalCents)}` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Fechar
          </Button>
          <Button type="submit" form="client-form" loading={saving} disabled={!form.name.trim() || !form.note.trim()}>
            {client ? "Salvar" : "Cadastrar cliente"}
          </Button>
        </>
      }
    >
      <form id="client-form" onSubmit={save} className="flex flex-col gap-4">
        <Field label="Nome ou apelido" error={errors.name}>
          {(p) => <Input {...p} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={60} autoComplete="off" placeholder="Ex.: Luan" />}
        </Field>
        <NamesakesNote namesakes={namesakes} />
        <Field label="Como lembrar" error={errors.note}>
          {(p) => <Input {...p} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={80} autoComplete="off" placeholder="Ex.: da rua 10, irmão do Ian, o gordo" />}
        </Field>
        <div className="flex items-end gap-1">
          <Field label="WhatsApp" optional error={errors.phone} className="flex-1">
            {(p) => <Input {...p} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} type="tel" inputMode="tel" maxLength={30} autoComplete="off" placeholder="(21) 99999-8888" />}
          </Field>
          {client?.phone && <WhatsAppLink client={client} />}
        </div>
      </form>
      {client && others.length > 0 && (
        <section aria-labelledby="merge-title" className="mt-5 flex flex-col gap-2 border-t border-rule pt-4">
          <h3 id="merge-title" className="text-[13px] font-[600]">
            É a mesma pessoa que outro cliente?
          </h3>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Juntar com" hint={`Junte os dois: as visitas de “${client.name}” passam para o outro nome e “${client.name}” sai da lista.`} className="min-w-44 flex-1">
              {(p) => (
                <Select {...p} value={intoId} onChange={(e) => setIntoId(e.target.value)}>
                  <option value="">Escolha o cliente</option>
                  {others
                    .slice()
                    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
                    .map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}{o.note ? ` · ${o.note}` : ""} {clientCode(o.number)}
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
