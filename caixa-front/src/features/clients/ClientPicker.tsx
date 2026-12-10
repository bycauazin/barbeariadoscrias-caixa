import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import type { ClientList } from "@/types/api";
import { clientCode, matchesClient, type ClientIdentity } from "./client-identity";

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
  const [saving, setSaving] = useState(false);
  const [createError, setCreateError] = useState<string>();
  const query = search.trim();
  const matches = query ? (data ?? []).filter((client) => matchesClient(client, query)).slice(0, 12) : [];

  function select(client: ClientIdentity) {
    onChange(client);
    setSearch("");
    onSearchPending?.(false);
  }

  async function create() {
    setSaving(true);
    setCreateError(undefined);
    try {
      const result = await api<ClientIdentity>("/clients", { method: "POST", body: { name: query } });
      select(result.data);
      void reload();
    } catch (caught) {
      setCreateError(caught instanceof ApiError ? caught.fields?.name ?? caught.message : "Não foi possível cadastrar o cliente.");
    } finally {
      setSaving(false);
    }
  }

  if (value) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-sm border border-field px-3">
        <span className="min-w-0 break-words text-[14px]">{value.name} <span className="text-muted">{clientCode(value.number)}</span></span>
        <Button type="button" variant="ghost" onClick={() => onChange(null)}>Trocar</Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Field label="Cliente" optional={optional ?? false} error={createError ?? error} hint={query ? "Selecione um cadastro ou cadastre um novo cliente." : undefined}>
        {(props) => (
          <Input
            {...props}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setCreateError(undefined);
              onSearchPending?.(Boolean(event.target.value.trim()));
            }}
            onKeyDown={(event) => { if (event.key === "Enter" && query) event.preventDefault(); }}
            maxLength={60}
            autoComplete="off"
            placeholder="Buscar por nome ou código"
            disabled={saving}
          />
        )}
      </Field>
      {listError && <Button type="button" variant="secondary" onClick={() => void reload()}>Tentar carregar clientes</Button>}
      {matches.length > 0 && (
        <ul className="max-h-48 overflow-auto rounded-sm border border-field">
          {matches.map((client) => (
            <li key={client.id}>
              <button
                type="button"
                disabled={saving}
                className="flex min-h-12 w-full items-center justify-between gap-2 px-3 text-left text-[14px] hover:bg-sunk"
                onClick={() => select(client)}
              >
                <span className="min-w-0 break-words">{client.name}</span>
                <span className="shrink-0 text-muted">{clientCode(client.number)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {data && query && !/^#?\d+$/.test(query) && (
        <Button type="button" variant="secondary" loading={saving} className="self-start" onClick={() => void create()}>
          Cadastrar “{query}”
        </Button>
      )}
    </div>
  );
}
