import { ExternalLink, MessageCircle, Unplug } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Card, CardHeader, PageHeader } from "@/components/ui/Layout";
import { QrCode } from "@/components/ui/QrCode";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import type { TelegramLink, TelegramStatus } from "@/types/api";

const EXAMPLES = [
  ["corte disfarçado 35 pix", "lança o atendimento (você confere e toca em Salvar)"],
  ["/novo", "lança só com botões, sem digitar"],
  ["quanto fiz hoje · fechamento", "só os seus números"],
  ["paguei lâminas 32 · paguei aluguel", "conta da barbearia, dividida com o sócio"],
  ["quanto eu devo · desfazer", "saldo entre sócios e desfazer o último"],
] as const;

/**
 * Configurações → Telegram: ties this account to a Telegram chat with a
 * one-time link (15 minutes). The bot then only answers that chat, and only
 * with what this account may see in the app.
 */
export function TelegramSettings() {
  const toast = useToast();
  const { user } = useAuth();
  const { data, error, reload } = useApi<TelegramStatus>("/telegram");
  const [link, setLink] = useState<TelegramLink | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  async function connect() {
    setBusy(true);
    try {
      const res = await api<TelegramLink>("/telegram/link", { method: "POST" });
      setLink(res.data);
      window.open(res.data.url, "_blank", "noopener");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    try {
      await api("/telegram/link", { method: "DELETE" });
      toast.success("Telegram desconectado.");
      setConfirm(false);
      setLink(null);
      void reload();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Telegram"
        description="Lance atendimentos e consulte o seu caixa pelo Telegram. Nada é salvo sem você tocar em Salvar. O bot só responde o chat ligado à sua conta."
      />
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? (
        <Skeleton className="h-40" />
      ) : !data.enabled ? (
        <Card className="px-5 py-5 text-[14px] text-muted">O bot do Telegram ainda não foi configurado neste servidor. Quem cuida do app precisa criar o bot e preencher as chaves TELEGRAM_*.</Card>
      ) : data.linked ? (
        <Card>
          <CardHeader
            title="Conectado"
            description={`Chat${data.username ? ` @${data.username}` : ""} ligado desde ${data.linkedAt ? new Date(data.linkedAt).toLocaleDateString("pt-BR") : "—"}.`}
            actions={
              <Button variant="danger-ghost" size="sm" onClick={() => setConfirm(true)}>
                <Unplug className="size-4" aria-hidden /> Desconectar
              </Button>
            }
          />
          <div className="px-5 py-4">
            <a href={`https://t.me/${data.botUsername}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-[14px] font-[560] text-accent-text hover:underline">
              Abrir @{data.botUsername} <ExternalLink className="size-3.5" aria-hidden />
            </a>
          </div>
        </Card>
      ) : (
        <Card>
          <CardHeader title="Conectar o Telegram" description="Toque no botão, abra o bot e toque em Começar. O link vale por 15 minutos e só uma vez." />
          <div className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center">
            <Button size="lg" onClick={connect} loading={busy} disabled={user?.demo}>
              <MessageCircle className="size-5" aria-hidden /> Conectar Telegram
            </Button>
            {user?.demo && <p className="text-[13px] text-muted">Indisponível na demonstração.</p>}
            {link && (
              <div className="flex items-center gap-4">
                <QrCode value={link.url} size={132} label="QR code para abrir o bot no celular" />
                <p className="max-w-56 text-[13px] text-muted">
                  No computador? Aponte a câmera do celular. Já conectou?{" "}
                  <button type="button" className="font-[560] text-accent-text underline-offset-4 hover:underline" onClick={() => void reload()}>
                    Atualizar
                  </button>
                </p>
              </div>
            )}
          </div>
        </Card>
      )}

      <Card>
        <CardHeader title="O que o bot entende" />
        <ul className="divide-y divide-rule">
          {EXAMPLES.map(([say, what]) => (
            <li key={say} className="flex flex-col gap-0.5 px-5 py-3 sm:flex-row sm:items-center sm:gap-4">
              <code className="font-mono text-[13.5px] text-ink sm:w-72 sm:shrink-0">{say}</code>
              <span className="text-[13.5px] text-muted">{what}</span>
            </li>
          ))}
        </ul>
      </Card>

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={disconnect}
        loading={busy}
        confirmLabel="Desconectar"
        title="Desconectar o Telegram?"
        description="O bot para de responder esse chat. Para ligar de novo, é só gerar outro link aqui."
      />
    </div>
  );
}
