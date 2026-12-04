import { ArrowDown, ArrowUp, Plus, Scissors, Sparkles } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input } from "@/components/ui/Field";
import { Badge, Card, PageHeader } from "@/components/ui/Layout";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/States";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { NoShop } from "@/features/shop/NoShop";
import { api, type ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatBRL } from "@/lib/money";
import { useApi } from "@/lib/use-api";
import type { ServiceItem, ServiceList } from "@/types/api";
import { SERVICE_ICONS, serviceIcon } from "./service-icons";

/** Add or edit one service: name, price and icon. */
/** `service` is the one being edited, or `{}` for a new one. */
function ServiceDialog({ service, onClose, onSaved }: { service: Partial<ServiceItem>; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const editing = Boolean(service?.id);
  const [name, setName] = useState(service?.name ?? "");
  const [priceCents, setPriceCents] = useState(service?.priceCents ?? 0);
  const [icon, setIcon] = useState<string>(service?.icon ?? "scissors");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const body = { name, priceCents, icon };
      await api(service.id ? `/services/${service.id}` : "/services", { method: editing ? "PATCH" : "POST", body });
      toast.success(editing ? "Serviço atualizado. Seu sócio vê a mudança no histórico da barbearia." : "Serviço cadastrado.");
      onSaved();
    } catch (caught) {
      // api() throws ApiError (fields always set) or, rarely, another Error (no fields).
      const error = caught as Error & Partial<Pick<ApiError, "fields">>;
      setErrors(error.fields ?? {});
      if (!error.fields || Object.keys(error.fields).length === 0) toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={editing ? "Editar serviço" : "Novo serviço"}
      description="Mudar o preço não muda os atendimentos já lançados."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="service-form" loading={saving}>
            Salvar
          </Button>
        </>
      }
    >
      <form id="service-form" onSubmit={save} noValidate className="flex flex-col gap-4">
        <Field label="Nome" error={errors.name} hint="Combos são serviços próprios, como “Corte + barba”.">
          {(a11y) => <Input {...a11y} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="off" />}
        </Field>
        <Field label="Preço" error={errors.priceCents}>
          {(a11y) => <MoneyInput {...a11y} value={priceCents} onChange={setPriceCents} />}
        </Field>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-[13px] font-[560]">Ícone</legend>
          <div className="grid grid-cols-5 gap-2">
            {Object.entries(SERVICE_ICONS).map(([key, { icon: Icon, label }]) => (
              <button
                key={key}
                type="button"
                onClick={() => setIcon(key)}
                aria-pressed={icon === key}
                aria-label={label}
                title={label}
                className={cn(
                  "grid h-12 place-items-center rounded-sm border transition-colors",
                  icon === key ? "border-accent bg-accent-soft text-accent-text" : "border-rule text-muted hover:border-field hover:text-ink",
                )}
              >
                <Icon className="size-5" aria-hidden />
              </button>
            ))}
          </div>
        </fieldset>
      </form>
    </Dialog>
  );
}

/**
 * Configurações → Serviços: the shop's list. Any partner adds, edits,
 * reorders and deactivates; every change goes to the shop's history.
 * A service already used is deactivated instead of deleted.
 */
export function ServicesSettings() {
  const { user } = useAuth();
  const toast = useToast();
  const { data: services, error, reload } = useApi<ServiceList>(user?.shop ? "/services" : null);
  const [editing, setEditing] = useState<Partial<ServiceItem> | null>(null); // service, or {} for a new one
  const [busy, setBusy] = useState(false);
  if (!user?.shop) return <NoShop />;

  async function run(fn: () => Promise<unknown>, message?: string) {
    setBusy(true);
    try {
      await fn();
      if (message) toast.success(message);
      reload();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const move = (index: number, delta: number) => {
    if (!services) return; // the arrows show only with the list
    const ids = services.map((s) => s.id);
    ids.splice(index + delta, 0, ...ids.splice(index, 1));
    run(() => api("/services/order", { method: "PUT", body: { ids } }));
  };
  const toggle = (s: ServiceItem) => run(() => api(`/services/${s.id}`, { method: "PATCH", body: { active: !s.active } }), s.active ? `“${s.name}” saiu da tela de lançar.` : `“${s.name}” voltou para a tela de lançar.`);
  const suggest = () => run(() => api("/services/suggested", { method: "POST" }), "Lista sugerida cadastrada. Ajuste os preços quando quiser.");

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Serviços"
        description="A lista é da barbearia: os sócios veem a mesma e qualquer um pode mudar. Cada mudança fica no histórico da barbearia. Os mais usados por você aparecem primeiro na hora de lançar."
        actions={
          (services?.length ?? 0) > 0 && (
            <Button onClick={() => setEditing({})}>
              <Plus className="size-4" aria-hidden /> Novo serviço
            </Button>
          )
        }
      />
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !services ? ( // loading (the first answer has not come yet)
        <Skeleton className="h-80" />
      ) : services.length === 0 ? (
        <EmptyState
          icon={Scissors}
          title="Nenhum serviço ainda"
          description="Cadastre o que vocês fazem e o preço de cada um. Dá para começar com uma lista pronta e ajustar."
          action={
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button onClick={suggest} loading={busy}>
                <Sparkles className="size-4" aria-hidden /> Usar lista sugerida
              </Button>
              <Button variant="secondary" onClick={() => setEditing({})}>
                <Plus className="size-4" aria-hidden /> Cadastrar um por um
              </Button>
            </div>
          }
        />
      ) : (
        <Card>
          <ul className="divide-y divide-rule">
            {services.map((s, i) => {
              const Icon = serviceIcon(s.icon);
              return (
                <li key={s.id} className={cn("flex items-center gap-3 px-4 py-2.5 sm:px-5", !s.active && "bg-sunk/50")}>
                  <span className={cn("grid size-10 shrink-0 place-items-center rounded-sm", s.active ? "bg-accent-soft text-accent-text" : "bg-sunk text-faint")}>
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <button type="button" onClick={() => setEditing(s)} className="group flex min-h-12 min-w-0 flex-1 flex-col items-start justify-center rounded-sm text-left">
                    <span className={cn("flex max-w-full items-center gap-2 text-[15px] font-[560]", !s.active && "text-muted")}>
                      <span className="truncate group-hover:underline">{s.name}</span>
                      {!s.active && <Badge>desativado</Badge>}
                    </span>
                    <span className="num text-[14px] text-muted">{formatBRL(s.priceCents, { reveal: true })}</span>
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    <Switch checked={s.active} onChange={() => toggle(s)} label={s.active ? `Desativar ${s.name}` : `Reativar ${s.name}`} disabled={busy} className="mx-2" />
                    <div className="flex flex-col">
                      <button type="button" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={`Subir ${s.name}`} className="grid h-6 w-10 place-items-center rounded-sm text-muted hover:bg-sunk hover:text-ink disabled:opacity-30">
                        <ArrowUp className="size-4" aria-hidden />
                      </button>
                      <button type="button" disabled={busy || i === services.length - 1} onClick={() => move(i, 1)} aria-label={`Descer ${s.name}`} className="grid h-6 w-10 place-items-center rounded-sm text-muted hover:bg-sunk hover:text-ink disabled:opacity-30">
                        <ArrowDown className="size-4" aria-hidden />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      {editing && (
        <ServiceDialog
          service={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </div>
  );
}
