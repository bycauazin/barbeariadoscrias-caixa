import { EllipsisVertical, Share, SquarePlus } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

const b = "font-[620]";

/**
 * Putting the app on the phone's home screen (PWA), step by step. Used by
 * Configurações → Instalar app and by the tutorial (/ajuda).
 * iPhone: Safari only (Compartilhar → Adicionar à Tela de Início); the
 * installed app keeps its own login, so it asks once. Android: Chrome menu.
 */
export const INSTALL_STEPS: Record<"ios" | "android", ReactNode[]> = {
  ios: [
    <>
      Abra <strong className={b}>caixadoscrias.vercel.app</strong> no <strong className={b}>Safari</strong>.
    </>,
    <>
      Toque em <Share className="inline size-4 align-[-3px]" aria-label="Compartilhar" /> <strong className={b}>Compartilhar</strong> (na barra de baixo; se não aparecer, toque
      em <strong className={b}>•••</strong> primeiro).
    </>,
    <>
      Toque em <SquarePlus className="inline size-4 align-[-3px]" aria-hidden /> <strong className={b}>Adicionar à Tela de Início</strong> e depois em{" "}
      <strong className={b}>Adicionar</strong>.
    </>,
    <>
      Abra pelo ícone <strong className={b}>Crias</strong> e entre com seu e-mail e senha. Só na primeira vez.
    </>,
  ],
  android: [
    <>
      Abra <strong className={b}>caixadoscrias.vercel.app</strong> no <strong className={b}>Chrome</strong>.
    </>,
    <>
      Toque em <EllipsisVertical className="inline size-4 align-[-3px]" aria-label="menu" />, no canto de cima.
    </>,
    <>
      Toque em <strong className={b}>Instalar app</strong> (ou Adicionar à tela inicial) e confirme.
    </>,
    <>
      Abra pelo ícone <strong className={b}>Crias</strong>. Você já entra logado.
    </>,
  ],
};

/** Numbered steps, big enough to follow with the phone in hand. */
export function InstallSteps({ where, compact = false }: { where: "ios" | "android"; compact?: boolean }) {
  return (
    <ol className={cn("flex flex-col", compact ? "gap-1.5 text-[13.5px] text-ink-2" : "gap-2 text-sm")}>
      {INSTALL_STEPS[where].map((step, i) => (
        <li key={i} className={cn("flex items-start gap-3", !compact && "rounded-sm bg-sunk px-3 py-2.5")}>
          <span
            className={cn(
              "num flex shrink-0 items-center justify-center rounded-full font-[650]",
              compact ? "size-5 bg-sunk text-[11.5px] text-ink" : "size-6 bg-accent text-[12.5px] text-accent-ink",
            )}
          >
            {i + 1}
          </span>
          <span className={compact ? "" : "pt-0.5"}>{step}</span>
        </li>
      ))}
    </ol>
  );
}
