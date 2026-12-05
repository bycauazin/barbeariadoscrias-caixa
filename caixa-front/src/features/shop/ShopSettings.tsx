import { Copy, Link2, Store, UserRound, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Field, Input } from "@/components/ui/Field";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui/Layout";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { api, type ApiError } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import type { ShopDetails, ShopInvite, ShopUpdateRequest } from "@/types/api";
import { NoShop } from "./NoShop";

const DATE = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "short", year: "numeric" });
const DATE_TIME = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

/** Name and city: any partner changes them, and it goes to the shop's history. Remounted (key) when the saved values change. */
function ShopForm({ shop, onSaved }: { shop: ShopDetails; onSaved: () => void }) {
  const toast = useToast();
  const { setUser } = useAuth();
  const [name, setName] = useState(shop.name);
  const [city, setCity] = useState(shop.city);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [saving, setSaving] = useState(false);
  const changed = name.trim() !== shop.name || city.trim() !== shop.city;

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const body: ShopUpdateRequest = {};
      if (name.trim() !== shop.name) body.name = name;
      if (city.trim() !== shop.city) body.city = city;
      const res = await api<ShopDetails>("/shop", { method: "PATCH", body });
      setUser((current) => current && { ...current, shop: { id: res.data.id, name: res.data.name, city: res.data.city } });
      toast.success("Barbearia atualizada. Seus sócios veem a mudança no histórico da barbearia.");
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
    <Card>
      <CardHeader title="A barbearia" description="Qualquer sócio pode mudar. Fica no histórico da barbearia." />
      <form onSubmit={save} noValidate className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
        <Field label="Nome" error={errors.name}>
          {(a11y) => <Input {...a11y} value={name} onChange={(e) => setName(e.target.value)} autoComplete="organization" />}
        </Field>
        <Field label="Cidade" error={errors.city}>
          {(a11y) => <Input {...a11y} value={city} onChange={(e) => setCity(e.target.value)} autoComplete="address-level2" />}
        </Field>
        <div className="sm:col-span-2">
          <Button type="submit" loading={saving} disabled={!changed}>
            Salvar
          </Button>
        </div>
      </form>
    </Card>
  );
}

/** "Convidar sócio": one open link at a time, valid for 7 days and one use. */
function InviteCard({ shop, onChanged, demo }: { shop: ShopDetails; onChanged: () => void; demo: boolean }) {
  const toast = useToast();
  const [created, setCreated] = useState<ShopInvite | null>(null); // shown once
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const full = shop.members.length >= shop.maxMembers;

  async function create() {
    setBusy(true);
    try {
      const res = await api<ShopInvite>("/shop/invite", { method: "POST" });
      setCreated(res.data);
      onChanged();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!created) return; // the button shows only with a link
    try {
      await navigator.clipboard.writeText(created.url);
      toast.success("Link copiado. Mande para o seu sócio.");
    } catch {
      toast.error("Não deu para copiar. Selecione o link e copie à mão.");
    }
  }

  async function cancel() {
    setBusy(true);
    try {
      await api("/shop/invite", { method: "DELETE" });
      setCreated(null);
      setCancelling(false);
      toast.success("Convite cancelado. O link deixou de funcionar.");
      onChanged();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (demo) {
    return (
      <Card>
        <CardHeader title="Convidar sócio" description="Na sua barbearia, você gera um link que vale por 7 dias e funciona uma vez." />
        <p className="px-5 pb-5 text-[14px] text-ink-2">Na demonstração não dá para convidar ninguém: a barbearia é fictícia.</p>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader
        title="Convidar sócio"
        description={`O link vale por 7 dias e funciona uma vez. Gerar outro cancela o anterior. Até ${shop.maxMembers} sócios.`}
      />
      <div className="flex flex-col gap-3 px-5 pb-5">
        {created ? (
          <>
            <p className="text-[14px] text-ink-2">Mande este link para o seu sócio. Por segurança, ele aparece só agora.</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input readOnly value={created.url} onFocus={(e) => e.target.select()} aria-label="Link do convite" className="font-mono text-[13px]" />
              <Button onClick={copy}>
                <Copy className="size-4" aria-hidden /> Copiar
              </Button>
            </div>
            <p className="text-[13px] text-muted">Vale até {DATE_TIME.format(new Date(created.expiresAt))}.</p>
          </>
        ) : shop.invite ? (
          <p className="flex items-start gap-2 text-[14px] text-ink-2">
            <Link2 className="mt-0.5 size-4 shrink-0 text-shared-text" aria-hidden />
            Há um convite aberto{shop.invite.createdByName ? `, criado por ${shop.invite.createdByName}` : ""}, válido até {DATE_TIME.format(new Date(shop.invite.expiresAt))}.
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button variant={created ? "secondary" : "primary"} onClick={create} loading={busy && !cancelling} disabled={full}>
            <Link2 className="size-4" aria-hidden /> {shop.invite || created ? "Gerar outro link" : "Gerar link de convite"}
          </Button>
          {(shop.invite || created) && (
            <Button variant="ghost" onClick={() => setCancelling(true)} disabled={busy}>
              <X className="size-4" aria-hidden /> Cancelar convite
            </Button>
          )}
        </div>
        {full && <p className="text-[13px] text-muted">A barbearia já tem o máximo de sócios.</p>}
      </div>
      <ConfirmDialog
        open={cancelling}
        onClose={() => setCancelling(false)}
        onConfirm={cancel}
        loading={busy}
        confirmLabel="Cancelar convite"
        title="Cancelar o convite?"
        description="O link deixa de funcionar na hora. Você pode gerar outro quando quiser."
      />
    </Card>
  );
}

/**
 * Configurações → Barbearia e sócios. Every partner has the same rights.
 * Partners appear by name only: nobody sees another partner's numbers.
 * Nobody removes another partner; leaving comes with the shared bills (stage 4).
 */
export function ShopSettings() {
  const { user } = useAuth();
  const { data: shop, error, reload } = useApi<ShopDetails>(user?.shop ? "/shop" : null);
  if (!user?.shop) return <NoShop />;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Barbearia e sócios" description="Todos os sócios têm os mesmos direitos. Cada um vê só o próprio caixa; as contas da barbearia, os dois veem." />
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !shop ? ( // loading (the first answer has not come yet)
        <Skeleton className="h-64" />
      ) : (
        <>
          <ShopForm key={`${shop.name}|${shop.city}`} shop={shop} onSaved={reload} />
          <Card>
            <CardHeader title={`Sócios (${shop.members.length})`} />
            <ul className="divide-y divide-rule border-t border-rule">
              {shop.members.map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sunk">
                    <UserRound className="size-4 text-muted" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-[15px] font-[560]">
                      {m.name} {m.isMe && <Badge tone="neutral">você</Badge>}
                    </span>
                    <span className="text-[13px] text-muted">sócio desde {DATE.format(new Date(m.joinedAt))}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <InviteCard shop={shop} onChanged={reload} demo={user.demo} />
          <LeaveCard demo={user.demo} />
        </>
      )}
    </div>
  );
}

/**
 * "Sair da barbearia": only with your balance in Contas da barbearia at zero
 * (the API refuses otherwise and says so). Your appointments stay yours in
 * the history of the shop; the last partner to leave closes the shop.
 */
function LeaveCard({ demo }: { demo: boolean }) {
  const toast = useToast();
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function leave() {
    setBusy(true);
    try {
      await api("/shop/leave", { method: "POST" });
      setUser((u) => (u ? { ...u, shop: null } : u));
      toast.success("Você saiu da barbearia.");
      navigate("/hoje", { replace: true });
    } catch (error) {
      toast.error((error as ApiError).message);
      setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Sair da barbearia"
        description="Ninguém remove o outro sócio: quem quiser sai. Só dá para sair com as contas da barbearia acertadas (saldo zero)."
        actions={
          <Button variant="danger-ghost" size="sm" disabled={demo} onClick={() => setOpen(true)}>
            <Store className="size-4" aria-hidden /> Sair
          </Button>
        }
      />
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={leave}
        loading={busy}
        confirmLabel="Sair da barbearia"
        title="Sair desta barbearia?"
        description="Você perde o acesso aos dados dela e às contas da barbearia. Para voltar, só com um convite novo de um sócio."
      />
    </Card>
  );
}
