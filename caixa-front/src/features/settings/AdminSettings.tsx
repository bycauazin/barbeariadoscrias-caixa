import { Check, Copy, Link2, Scissors, ShieldCheck, Store, Trash2, UserRoundCheck, Users } from "lucide-react";
import { useState } from "react";
import { Navigate } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Field";
import { HelpTip } from "@/components/ui/Help";
import { Badge, PageHeader } from "@/components/ui/Layout";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import type { AdminShops, AdminSignupInvites, AdminUser, AdminUsers, PublicUser, SignupInviteMade } from "@/types/api";

const DATE = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "short", year: "numeric" });

/** Where the account stands, in one badge. */
function Status({ user }: { user: AdminUser }) {
  if (user.approvedAt) return <Badge tone="positive">liberada</Badge>;
  if (!user.emailVerified) return <Badge tone="neutral">falta confirmar o e-mail</Badge>;
  return <Badge tone="warning">aguardando você</Badge>;
}

function UserRow({
  user,
  me,
  onApprove,
  onRemove,
  busy,
}: {
  user: AdminUser;
  me: PublicUser;
  onApprove: (user: AdminUser) => void;
  onRemove: (user: AdminUser) => void;
  busy: string | null;
}) {
  const waiting = !user.approvedAt;
  const removable = user.id !== me.id && user.role !== "ADMIN";
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 md:px-5">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-[14px] font-[560]">
          {user.name}
          {user.role === "ADMIN" && <Badge tone="accent">admin</Badge>}
          {user.id === me.id && <span className="text-[12px] font-normal text-faint">(você)</span>}
        </p>
        <p className="truncate text-[13px] text-muted">{user.email}</p>
        {(user.pendingShop || user.shop) && (
          <p className="mt-1 flex items-center gap-1.5 text-[13px]">
            <Store className="size-3.5 shrink-0 text-muted" aria-hidden />
            {user.pendingShop ? (
              <span>
                Quer abrir <strong className="font-[600]">{user.pendingShop.name}</strong>, em {user.pendingShop.city}
              </span>
            ) : (
              <span>Sócio da {user.shop?.name}</span>
            )}
          </p>
        )}
        <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-faint">
          <Status user={user} />
          <span>conta criada em {DATE.format(new Date(user.createdAt))}</span>
          {user.twoFactorEnabled && (
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="size-3.5" aria-hidden /> duas etapas
            </span>
          )}
        </p>
      </div>
      <span className="flex shrink-0 items-center gap-1.5">
        {waiting && (
          <Button size="sm" onClick={() => onApprove(user)} loading={busy === user.id}>
            <Check className="size-3.5" aria-hidden /> Liberar
          </Button>
        )}
        {removable && (
          <Button variant="danger-ghost" size="sm" onClick={() => onRemove(user)} disabled={busy === user.id}>
            <Trash2 className="size-3.5" aria-hidden /> {waiting ? "Recusar" : "Excluir"}
          </Button>
        )}
      </span>
    </li>
  );
}

/**
 * "Links de cadastro": a single-use link (7 days) for one person to open a
 * shop of their own, without approval, even with the public sign-up closed.
 * The link shows only right after it is made (the database keeps its HMAC).
 */
function SignupLinks() {
  const toast = useToast();
  const { data, reload } = useApi<AdminSignupInvites>("/admin/signup-invites");
  const [label, setLabel] = useState("");
  const [made, setMade] = useState<SignupInviteMade | null>(null);
  const [busy, setBusy] = useState(false);
  // A used link whose sign-up never confirmed the e-mail: cancelling it removes that account, so ask first.
  const [undoing, setUndoing] = useState<AdminSignupInvites[number] | null>(null);
  const [cancelling, setCancelling] = useState(false);

  async function make() {
    setBusy(true);
    try {
      const res = await api<SignupInviteMade>("/admin/signup-invites", { method: "POST", body: { label: label.trim() || null } });
      setMade(res.data);
      setLabel("");
      reload();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!made) return; // the button shows only with a link
    try {
      await navigator.clipboard.writeText(made.url);
      toast.success("Link copiado. Mande para a pessoa.");
    } catch {
      toast.error("Não deu para copiar. Selecione o link e copie à mão.");
    }
  }

  async function cancel(id: string, used = false) {
    setCancelling(true);
    try {
      await api(`/admin/signup-invites/${id}`, { method: "DELETE" });
      toast.success(used ? "Cadastro desfeito. Gere um link novo para a pessoa." : "Link cancelado. Ele deixou de funcionar.");
      setUndoing(null);
      reload();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setCancelling(false);
    }
  }

  const links = data ?? [];
  return (
    <section className="sheet overflow-hidden">
      <p className="flex items-center gap-2 border-b border-rule bg-sunk/50 px-4 py-2 text-[12.5px] font-[580] text-muted md:px-5">
        <Link2 className="size-4" aria-hidden /> Links de cadastro
        <HelpTip about="links de cadastro">
          Para alguém abrir a própria barbearia sem passar pela liberação, mesmo com o cadastro fechado. Vale por 7 dias e funciona uma vez. A barbearia começa vazia, e os valores dela são só dela.
        </HelpTip>
      </p>
      <div className="flex flex-col gap-3 px-4 py-4 md:px-5">
        {made ? (
          <>
            <p className="text-[14px] text-ink-2">Mande este link. Por segurança, ele aparece só agora.</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input readOnly value={made.url} onFocus={(e) => e.target.select()} aria-label="Link de cadastro" className="font-mono text-[13px]" />
              <Button onClick={copy}>
                <Copy className="size-4" aria-hidden /> Copiar
              </Button>
            </div>
            <button type="button" onClick={() => setMade(null)} className="min-h-11 self-start text-[13.5px] font-[560] text-muted hover:text-ink">
              Gerar outro link
            </button>
          </>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} placeholder="Para quem é (só você vê)" aria-label="Para quem é o link" />
            <Button onClick={make} loading={busy} className="shrink-0">
              <Link2 className="size-4" aria-hidden /> Gerar link
            </Button>
          </div>
        )}
      </div>
      {links.length > 0 && (
        <ul className="divide-y divide-rule border-t border-rule">
          {links.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 md:px-5">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-[14px] font-[560]">
                  {l.label ?? "Sem nome"}
                  {l.status === "USED" && l.usedBy && !l.usedBy.emailVerified ? (
                    <Badge tone="warning">e-mail não confirmado</Badge>
                  ) : l.status === "USED" ? <Badge tone="positive">usado</Badge> : l.status === "EXPIRED" ? <Badge tone="neutral">vencido</Badge> : <Badge tone="warning">aberto</Badge>}
                </p>
                <p className="text-[12.5px] text-faint">
                  {l.usedBy ? `${l.usedBy.name} · ${l.usedBy.email}` : l.status === "OPEN" ? `vale até ${DATE.format(new Date(l.expiresAt))}` : `venceu em ${DATE.format(new Date(l.expiresAt))}`}
                </p>
              </div>
              {l.cancellable && (
                <Button variant="ghost" size="sm" onClick={() => (l.status === "USED" ? setUndoing(l) : cancel(l.id))}>
                  Cancelar
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={Boolean(undoing)}
        onClose={() => setUndoing(null)}
        onConfirm={() => undoing && cancel(undoing.id, true)}
        loading={cancelling}
        confirmLabel="Desfazer cadastro"
        title="Desfazer este cadastro?"
        description={`A conta ${undoing?.usedBy?.email ?? ""} nunca confirmou o e-mail (pode ter sido digitado errado). Ela é apagada e o link deixa de valer. Depois, gere um link novo para a pessoa.`}
      />
    </section>
  );
}

/** The shops on the platform: names, cities and partners. Never an amount. */
function ShopsList() {
  const { data, error, loading, reload } = useApi<AdminShops>("/admin/shops");
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading && !data) return <Skeleton className="h-32" />;
  const shops = data ?? [];
  return (
    <section className="sheet overflow-hidden">
      <p className="flex items-center gap-2 border-b border-rule bg-sunk/50 px-4 py-2 text-[12.5px] font-[580] text-muted md:px-5">
        <Scissors className="size-4" aria-hidden /> Barbearias ({shops.length})
      </p>
      {shops.length === 0 ? (
        <p className="px-4 py-5 text-[14px] text-muted md:px-5">Nenhuma barbearia ainda.</p>
      ) : (
        <ul className="divide-y divide-rule">
          {shops.map((shop) => (
            <li key={shop.id} className="px-4 py-3 md:px-5">
              <p className="text-[14px] font-[600]">{shop.name}</p>
              <p className="text-[13px] text-muted">
                {shop.city} · desde {DATE.format(new Date(shop.createdAt))}
              </p>
              <p className="mt-1 text-[13px]">{shop.members.map((m) => m.name).join(", ")}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Configurações → Admin da plataforma (platform admins only): new shops wait
 * here until they are let in ("Liberar", which creates the shop) or refused
 * (the account is deleted). Partners who came through an invite never wait.
 * Names, e-mails and cities only: the admin never sees an amount.
 * Demo accounts are not listed: they delete themselves.
 */
export function AdminSettings() {
  const { user: me } = useAuth();
  const toast = useToast();
  const { data, error, loading, reload } = useApi<AdminUsers>(me?.role === "ADMIN" ? "/admin/users" : null);
  const [removing, setRemoving] = useState<AdminUser | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (me?.role !== "ADMIN") return <Navigate to="/configuracoes" replace />;

  async function approve(user: AdminUser) {
    setBusy(user.id);
    try {
      await api(`/admin/users/${user.id}/approve`, { method: "POST" });
      toast.success(`${user.pendingShop ? `${user.pendingShop.name} foi criada e ` : ""}${user.name} já pode entrar. Mandamos um e-mail avisando.`);
      reload();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    const user = removing;
    if (!user) return; // the dialog only confirms while open
    setBusy(user.id);
    try {
      await api(`/admin/users/${user.id}`, { method: "DELETE" });
      toast.success(user.approvedAt ? "Conta excluída." : "Pedido recusado e conta excluída.");
      setRemoving(null);
      reload();
    } catch (err) {
      toast.error((err as Error).message);
      setRemoving(null);
    } finally {
      setBusy(null);
    }
  }

  const users = data ?? [];
  const waiting = users.filter((u) => !u.approvedAt);
  const active = users.filter((u) => u.approvedAt);
  const row = (u: AdminUser) => <UserRow key={u.id} user={u} me={me} onApprove={approve} onRemove={setRemoving} busy={busy} />;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Admin da plataforma"
        description="Quem abre uma barbearia nova pelo site só entra depois que você libera. Quem chega por um link de cadastro seu ou por convite de sócio não passa por aqui. Você vê nomes e cidades, nunca valores."
      />

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !data ? (
        <Skeleton className="h-48" />
      ) : (
        <>
          <section className="sheet overflow-hidden">
            <p className="flex items-center gap-2 border-b border-rule bg-sunk/50 px-4 py-2 text-[12.5px] font-[580] text-muted md:px-5">
              <UserRoundCheck className="size-4" aria-hidden /> Pedidos de acesso {waiting.length > 0 && `(${waiting.length})`}
            </p>
            {waiting.length === 0 ? (
              <p className="px-4 py-5 text-[14px] text-muted md:px-5">Nenhum pedido esperando.</p>
            ) : (
              <ul className="divide-y divide-rule">{waiting.map(row)}</ul>
            )}
          </section>
          <section className="sheet overflow-hidden">
            <p className="flex items-center gap-2 border-b border-rule bg-sunk/50 px-4 py-2 text-[12.5px] font-[580] text-muted md:px-5">
              <Users className="size-4" aria-hidden /> Contas liberadas ({active.length})
            </p>
            <ul className="divide-y divide-rule">{active.map(row)}</ul>
          </section>
          <SignupLinks />
          <ShopsList />
        </>
      )}

      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        onConfirm={remove}
        loading={Boolean(removing) && busy === removing?.id}
        confirmLabel={removing?.approvedAt ? "Excluir conta" : "Recusar"}
        title={removing?.approvedAt ? `Excluir a conta de ${removing?.name}?` : `Recusar o pedido de ${removing?.name}?`}
        description={
          removing?.approvedAt
            ? "A conta e os dados que são só dela (atendimentos, clientes) são apagados para sempre. Se for o último sócio, a barbearia vai junto. Isso não pode ser desfeito."
            : "A conta é excluída. Se a pessoa tentar de novo, um novo pedido aparece aqui."
        }
      />
    </div>
  );
}
