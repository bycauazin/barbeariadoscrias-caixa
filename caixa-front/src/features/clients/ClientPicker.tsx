import { MessageCircle } from "lucide-react";
import { type KeyboardEvent, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { api, ApiError } from "@/lib/api";
import { formatDate } from "@/lib/dates";
import { useApi } from "@/lib/use-api";
import type { ClientList } from "@/types/api";
import { clientCode, clientLabel, formatPhone, matchesClient, namesakesOf, whatsappUrl, type ClientIdentity } from "./client-identity";

/** Opens the client's WhatsApp conversation (so the barber remembers who it is). */
export function WhatsAppLink({ client, className }: { client: Pick<ClientIdentity, "name" | "phone">; className?: string }) {
  if (!client.phone) return null;
  return (
    <a
      href={whatsappUrl(client.phone)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Abrir o WhatsApp de ${client.name} (${formatPhone(client.phone)})`}
      title={formatPhone(client.phone)}
      className={className ?? "grid size-12 shrink-0 place-items-center rounded-sm text-positive hover:bg-sunk"}
    >
      <MessageCircle className="size-5" aria-hidden />
    </a>
  );
}

/** "Você já tem: Luan (da rua 10), Luan #0003." when the name is taken. */
export function NamesakesNote({ namesakes }: { namesakes: readonly ClientIdentity[] }) {
  if (namesakes.length === 0) return null;
  return (
    <p className="rounded-sm bg-sunk px-3 py-2 text-[13px] text-muted">
      Você já tem: {namesakes.map((c) => (c.note ? `${c.name} (${c.note})` : `${c.name} ${clientCode(c.number)}`)).join(", ")}. Diga outro jeito de lembrar deste.
    </p>
  );
}

/** Enter inside the sheet's form must not save the appointment: it runs `action` instead. */
const onEnter = (action: () => void) => (event: KeyboardEvent<HTMLInputElement>) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  action();
};

export function ClientPicker({
  value, onChange, optional, error, onSearchPending,
}: {
  value: ClientIdentity | null;
  onChange: (client: ClientIdentity | null) => void;
  optional?: boolean;
  error?: string | undefined;
  onSearchPending?: (pending: boolean) => void;
}) {
  const { data, error: listError, reload } = useApi<ClientList>("/clients");
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ name: "", note: "", phone: "" });
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; note?: string; phone?: string; form?: string }>({});
  const query = search.trim();
  const matches = query ? (data ?? []).filter((client) => matchesClient(client, query)).slice(0, 12) : [];
  const namesakes = creating ? namesakesOf(data ?? [], draft.name) : [];

  function select(client: ClientIdentity) {
    onChange(client);
    setSearch("");
    setCreating(false);
    onSearchPending?.(false);
  }

  function startCreating() {
    setDraft({ name: /^#?\d+$/.test(query) ? "" : query, note: "", phone: "" });
    setErrors({});
    setCreating(true);
  }

  async function create() {
    if (!draft.name.trim() || !draft.note.trim() || saving) return;
    setSaving(true);
    setErrors({});
    try {
      const result = await api<ClientIdentity>("/clients", { method: "POST", body: { name: draft.name.trim(), note: draft.note.trim(), phone: draft.phone.trim() } });
      select(result.data);
      void reload();
    } catch (caught) {
      if (caught instanceof ApiError && caught.fields) setErrors({ name: caught.fields.name, note: caught.fields.note, phone: caught.fields.phone });
      else setErrors({ form: caught instanceof ApiError ? caught.message : "Não foi possível cadastrar o cliente." });
    } finally {
      setSaving(false);
    }
  }

  if (value) {
    return (
      <div className="flex items-center gap-1 rounded-sm border border-field pl-3">
        <span className="min-w-0 flex-1 py-2 text-[14px]">
          <span className="block break-words font-[560]">{value.name} <span className="font-normal text-muted">{clientCode(value.number)}</span></span>
          {value.note && <span className="block break-words text-[13px] text-muted">{value.note}</span>}
        </span>
        <WhatsAppLink client={value} />
        <Button type="button" variant="ghost" onClick={() => onChange(null)}>Trocar</Button>
      </div>
    );
  }

  if (creating) {
    return (
      <div className="flex flex-col gap-3 rounded-sm border border-field p-3">
        <p className="text-[13px] font-[600]">Novo cliente</p>
        <Field label="Nome ou apelido" error={errors.name}>
          {(props) => <Input {...props} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} onKeyDown={onEnter(() => void create())} maxLength={60} autoComplete="off" placeholder="Ex.: Luan" />}
        </Field>
        <NamesakesNote namesakes={namesakes} />
        <Field label="Como lembrar" error={errors.note}>
          {(props) => <Input {...props} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} onKeyDown={onEnter(() => void create())} maxLength={80} autoComplete="off" placeholder="Ex.: da rua 10, irmão do Ian, o gordo" autoFocus={Boolean(draft.name.trim())} />}
        </Field>
        <Field label="WhatsApp" optional error={errors.phone}>
          {(props) => <Input {...props} value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} onKeyDown={onEnter(() => void create())} type="tel" inputMode="tel" maxLength={30} autoComplete="off" placeholder="(21) 99999-8888" />}
        </Field>
        {errors.form && <p role="alert" className="text-[13px] text-danger">{errors.form}</p>}
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={() => setCreating(false)} disabled={saving}>Voltar</Button>
          <Button type="button" loading={saving} disabled={!draft.name.trim() || !draft.note.trim()} onClick={() => void create()}>Cadastrar cliente</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Field label="Cliente" optional={optional ?? false} error={error} hint={query ? "Toque no cliente certo. Se for alguém novo, cadastre." : undefined}>
        {(props) => (
          <Input
            {...props}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              onSearchPending?.(Boolean(event.target.value.trim()));
            }}
            onKeyDown={(event) => { if (event.key === "Enter" && query) event.preventDefault(); }}
            maxLength={60}
            autoComplete="off"
            placeholder="Nome, apelido, rua ou código"
          />
        )}
      </Field>
      {listError && <Button type="button" variant="secondary" onClick={() => void reload()}>Tentar carregar clientes</Button>}
      {matches.length > 0 && (
        <ul className="max-h-60 overflow-auto rounded-sm border border-field">
          {matches.map((client) => (
            <li key={client.id}>
              <button
                type="button"
                className="flex min-h-12 w-full items-center justify-between gap-2 px-3 py-2 text-left text-[14px] hover:bg-sunk"
                onClick={() => select(client)}
              >
                <span className="min-w-0">
                  <span className="block break-words">{clientLabel(client)}</span>
                  <span className="block text-[12.5px] text-muted">
                    {client.lastVisit ? `última vez ${formatDate(client.lastVisit).slice(0, 5)}` : "ainda sem visita"}
                    {client.phone ? ` · WhatsApp final ${client.phone.slice(-4)}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-muted">{clientCode(client.number)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {data && query && (
        <Button type="button" variant="secondary" className="self-start" onClick={startCreating}>
          {/^#?\d+$/.test(query) ? "Cadastrar novo cliente" : `Cadastrar novo: “${query}”`}
        </Button>
      )}
    </div>
  );
}
