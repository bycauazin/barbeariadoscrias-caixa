import { CheckCircle2, Download, ExternalLink } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Badge, Card, CardHeader } from "@/components/ui/Layout";
import { QrCode } from "@/components/ui/QrCode";
import { useToast } from "@/components/ui/Toast";
import { InstallSteps } from "@/features/help/install-steps";
import { isInAppBrowser, isStandalone, platform, useInstallPrompt } from "@/lib/pwa";

/** Configurações → Instalar app: put the app on the phone's home screen, like an app. */
export function InstallSettings() {
  const toast = useToast();
  const { canPrompt, install } = useInstallPrompt();
  const [busy, setBusy] = useState(false);
  const installed = isStandalone();
  const where = platform();
  const inApp = where !== "desktop" && isInAppBrowser();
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
      <Card data-tour="install">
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
          ) : inApp ? (
            <p className="flex items-start gap-2 rounded-sm bg-warn-soft px-3 py-2.5 text-sm text-ink">
              <ExternalLink className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                Daqui não dá para instalar. Toque em <strong className="font-[620]">•••</strong> e em{" "}
                <strong className="font-[620]">Abrir no {where === "ios" ? "Safari" : "Chrome"}</strong>, depois volte aqui.
              </span>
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
                Aponte a câmera do celular para o código. Depois, no celular, abra <strong className="font-[620]">Configurações → Instalar app</strong>.
              </p>
            </div>
          ) : (
            <InstallSteps where={where} />
          )}
        </div>
      </Card>

      {!installed && (
        <Card>
          <CardHeader title="iPhone e Android" description="Os passos mudam um pouco de um celular para outro." />
          <div className="grid gap-6 px-5 py-5 sm:grid-cols-2">
            {(
              [
                ["iPhone", "ios"],
                ["Android", "android"],
              ] as const
            ).map(([label, key]) => (
              <div key={key}>
                <p className="mb-2 text-[12.5px] font-[600] text-muted">{label}</p>
                <InstallSteps where={key} compact />
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
