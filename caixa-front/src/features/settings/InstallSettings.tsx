import { CheckCircle2, Download, EllipsisVertical, Share, SquarePlus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Badge, Card, CardHeader } from "@/components/ui/Layout";
import { QrCode } from "@/components/ui/QrCode";
import { useToast } from "@/components/ui/Toast";
import { isStandalone, platform, useInstallPrompt } from "@/lib/pwa";

const STEPS = {
  ios: [
    <>Abra o app no <strong className="font-[620]">Safari</strong>.</>,
    <>Toque em <Share className="inline size-4 align-[-3px]" aria-label="Compartilhar" /> <strong className="font-[620]">Compartilhar</strong>, na barra de baixo.</>,
    <>Toque em <SquarePlus className="inline size-4 align-[-3px]" aria-hidden /> <strong className="font-[620]">Adicionar à Tela de Início</strong> e depois em Adicionar.</>,
  ],
  android: [
    <>Abra o app no <strong className="font-[620]">Chrome</strong>.</>,
    <>Toque em <EllipsisVertical className="inline size-4 align-[-3px]" aria-label="menu" />, no canto de cima.</>,
    <>Toque em <strong className="font-[620]">Instalar app</strong> (ou Adicionar à tela inicial).</>,
  ],
};

/** Configurações → Instalar app: put the app on the phone's home screen, like an app. */
export function InstallSettings() {
  const toast = useToast();
  const { canPrompt, install } = useInstallPrompt();
  const [busy, setBusy] = useState(false);
  const installed = isStandalone();
  const where = platform();
  const url = window.location.origin;

  async function onInstall() {
    setBusy(true);
    try {
      if (await install()) toast.success("Pronto! O app está na sua tela inicial.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader
          title="Baixar no celular"
          description="Instale o app na tela inicial: abre em tela cheia, como um aplicativo, e continua logado. Não precisa de loja."
          actions={installed ? <Badge tone="positive">Instalado</Badge> : null}
        />
        <div className="flex flex-col gap-4 px-5 py-5">
          {installed ? (
            <p className="flex items-center gap-2 text-sm">
              <CheckCircle2 className="size-4 text-positive" aria-hidden /> Você já está usando o app instalado.
            </p>
          ) : canPrompt ? (
            <div>
              <Button onClick={onInstall} loading={busy}>
                <Download className="size-4" aria-hidden /> Instalar app
              </Button>
            </div>
          ) : where === "desktop" ? (
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              <div className="rounded-sm bg-white p-2">
                <QrCode value={url} size={152} label="QR code para abrir o app no celular" />
              </div>
              <p className="text-sm">
                Leia o QR code com a câmera do celular para abrir o app lá. Depois, volte aqui em <strong className="font-[620]">Configurações → Instalar app</strong> pelo
                celular e siga os passos.
              </p>
            </div>
          ) : (
            <ol className="flex flex-col gap-2 text-sm">
              {STEPS[where].map((step, i) => (
                <li key={i} className="flex items-start gap-3 rounded-sm bg-sunk px-3 py-2.5">
                  <span className="num flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-[12.5px] font-[650] text-accent-ink">{i + 1}</span>
                  <span className="pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </Card>

      {!installed && (
        <Card>
          <CardHeader title="Em outro aparelho" description="Os passos mudam um pouco de um celular para outro." />
          <div className="grid gap-6 px-5 py-5 sm:grid-cols-2">
            {([
              ["iPhone", "ios"],
              ["Android", "android"],
            ] as const).map(([label, key]) => (
              <div key={key}>
                <p className="label mb-2">{label}</p>
                <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-[13.5px] text-muted">
                  {STEPS[key].map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
