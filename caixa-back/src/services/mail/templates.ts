import { env } from "../../config/env.ts";

/**
 * E-mail texts (pt-BR). Each returns `{ subject, text, html }`. Links carry the
 * token after "#", so it never reaches a server log or a Referer header.
 */

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escape = (value: unknown): string => String(value).replace(/[&<>"']/g, (c) => ENTITIES[c] ?? c);

/** What every template returns. */
export type MailContent = { subject: string; text: string; html: string };

export const appLink = (path: string, token?: string | null): string => `${env.APP_ORIGIN}${path}${token ? `#token=${token}` : ""}`;

/** Plain layout: greeting, paragraphs, one button, a closing note. */
type Layout = { name: string; paragraphs: string[]; button?: { label: string; href: string }; note?: string };

function layout({ name, paragraphs, button, note }: Layout): { text: string; html: string } {
  const text = [`Olá, ${name}!`, "", ...paragraphs.flatMap((p) => [p, ""]), ...(button ? [`${button.label}: ${button.href}`, ""] : []), ...(note ? [note, ""] : []), "— Barbearia dos Crias"].join("\n");
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;padding:24px;background:#F6F2EA;font-family:Arial,Helvetica,sans-serif;color:#1C1B19">
<div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #E2DBCD;border-radius:12px;padding:28px">
<p style="margin:0 0 16px;font-size:16px">Olá, ${escape(name)}!</p>
${paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.5">${escape(p)}</p>`).join("\n")}
${button ? `<p style="margin:22px 0"><a href="${escape(button.href)}" style="display:inline-block;background:#B3261E;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold;font-size:15px">${escape(button.label)}</a></p>
<p style="margin:0 0 14px;font-size:12.5px;color:#5E5A52;word-break:break-all">Se o botão não abrir, copie este endereço: ${escape(button.href)}</p>` : ""}
${note ? `<p style="margin:18px 0 0;font-size:13px;color:#5E5A52">${escape(note)}</p>` : ""}
<p style="margin:22px 0 0;font-size:13px;color:#5E5A52">— Barbearia dos Crias</p>
</div></body></html>`;
  return { text, html };
}

export function verifyEmail({ name, token }: { name: string; token: string }): MailContent {
  return {
    subject: "Confirme seu e-mail na Barbearia dos Crias",
    ...layout({
      name,
      paragraphs: ["Falta só um passo para usar sua conta: confirme que este e-mail é seu."],
      button: { label: "Confirmar e-mail", href: appLink("/confirmar-email", token) },
      note: "O link vale por 24 horas. Se você não criou uma conta na Barbearia dos Crias, ignore este e-mail.",
    }),
  };
}

/** Someone tried to sign up with an address that already has an account. */
export function accountExists({ name }: { name: string }): MailContent {
  return {
    subject: "Você já tem uma conta na Barbearia dos Crias",
    ...layout({
      name,
      paragraphs: ["Alguém tentou criar uma conta com este e-mail, mas ele já está cadastrado.", "Se foi você, é só entrar. Se esqueceu a senha, peça uma nova na tela de entrada."],
      button: { label: "Entrar", href: appLink("/login") },
      note: "Se não foi você, ignore este e-mail: nada mudou na sua conta.",
    }),
  };
}

export function resetPassword({ name, token }: { name: string; token: string }): MailContent {
  return {
    subject: "Redefinir sua senha da Barbearia dos Crias",
    ...layout({
      name,
      paragraphs: ["Recebemos um pedido para criar uma nova senha para a sua conta."],
      button: { label: "Criar nova senha", href: appLink("/redefinir-senha", token) },
      note: "O link vale por 30 minutos e só funciona uma vez. Se você não pediu, ignore este e-mail: sua senha continua a mesma.",
    }),
  };
}

export function confirmNewEmail({ name, token }: { name: string; token: string }): MailContent {
  return {
    subject: "Confirme seu novo e-mail na Barbearia dos Crias",
    ...layout({
      name,
      paragraphs: ["Você pediu para usar este endereço na sua conta da Barbearia dos Crias. Confirme para concluir a troca."],
      button: { label: "Confirmar novo e-mail", href: appLink("/confirmar-novo-email", token) },
      note: "O link vale por 1 hora. Se você não pediu, ignore este e-mail.",
    }),
  };
}

/** Sent to the old address when someone asks to change it. */
export function emailChangeRequested({ name, newEmail }: { name: string; newEmail: string }): MailContent {
  return {
    subject: "Pedido para trocar o e-mail da sua conta",
    ...layout({
      name,
      paragraphs: [`Pediram para trocar o e-mail da sua conta da Barbearia dos Crias para ${newEmail}. A troca só acontece quando o novo endereço for confirmado.`],
      note: "Se não foi você, troque sua senha agora em Configurações → Perfil.",
    }),
  };
}

export function twoFactorEnabled({ name }: { name: string }): MailContent {
  return {
    subject: "Verificação em duas etapas ativada",
    ...layout({
      name,
      paragraphs: [
        "A verificação em duas etapas foi ativada na sua conta da Barbearia dos Crias. A partir de agora, ao entrar, além da senha será pedido o código do app autenticador.",
        "Os outros aparelhos conectados foram desconectados.",
      ],
      note: "Se não foi você, troque sua senha agora e desative a verificação em Configurações → Segurança.",
    }),
  };
}

export function twoFactorDisabled({ name }: { name: string }): MailContent {
  return {
    subject: "Verificação em duas etapas desativada",
    ...layout({
      name,
      paragraphs: ["A verificação em duas etapas foi desativada na sua conta da Barbearia dos Crias. Agora basta a senha para entrar."],
      note: "Se não foi você, troque sua senha agora e ative a verificação de novo em Configurações → Segurança.",
    }),
  };
}

/** A recovery code was used to sign in or confirm an action. */
export function recoveryCodeUsed({ name, left }: { name: string; left: number }): MailContent {
  return {
    subject: "Um código de recuperação foi usado",
    ...layout({
      name,
      paragraphs: [
        "Um dos seus códigos de recuperação da verificação em duas etapas acabou de ser usado.",
        left > 0 ? `Restam ${left} código(s). Se estiver acabando, gere novos em Configurações → Segurança.` : "Não restam códigos. Gere novos em Configurações → Segurança.",
      ],
      note: "Se não foi você, troque sua senha agora.",
    }),
  };
}

export function accountDeleted({ name }: { name: string }): MailContent {
  return {
    subject: "Sua conta da Barbearia dos Crias foi excluída",
    ...layout({
      name,
      paragraphs: ["Sua conta e todos os dados dela foram excluídos da Barbearia dos Crias, como você pediu. Isso não pode ser desfeito."],
      note: "Se não foi você quem pediu, responda este e-mail.",
    }),
  };
}

/** Sent after a password reset by e-mail. */
export function passwordChanged({ name }: { name: string }): MailContent {
  return {
    subject: "Sua senha da Barbearia dos Crias foi alterada",
    ...layout({
      name,
      paragraphs: ["A senha da sua conta acabou de ser redefinida, e todos os aparelhos foram desconectados."],
      note: "Se não foi você, peça uma nova senha na tela de entrada imediatamente.",
    }),
  };
}

/** To each platform admin: someone confirmed their e-mail and wants to open a new shop. */
export function approvalRequested({ name, applicantName, applicantEmail, shopName, shopCity }: { name: string; applicantName: string; applicantEmail: string; shopName: string | null; shopCity: string | null }): MailContent {
  return {
    subject: `${applicantName} quer abrir ${shopName ? `a ${shopName}` : "uma barbearia"} no app`,
    ...layout({
      name,
      paragraphs: [
        `${applicantName} (${applicantEmail}) criou uma conta e confirmou o e-mail${shopName ? ` para a barbearia “${shopName}”, em ${shopCity}` : ""}. A pessoa só consegue entrar depois que você liberar.`,
      ],
      button: { label: "Ver pedidos", href: appLink("/configuracoes/admin") },
      note: "Se você não conhece essa barbearia, recuse o pedido: a conta é excluída.",
    }),
  };
}

/** The account was let in by the platform admin (and the shop was created). */
export function accountApproved({ name, shopName }: { name: string; shopName: string | null }): MailContent {
  return {
    subject: "Sua barbearia foi liberada",
    ...layout({
      name,
      paragraphs: [
        `Boa notícia: ${shopName ? `a ${shopName} foi aprovada` : "sua conta foi aprovada"}. Já dá para entrar, cadastrar os serviços e convidar o seu sócio.`,
      ],
      button: { label: "Entrar", href: appLink("/login") },
    }),
  };
}

/** To the other partners: someone joined the shop through an invite. */
export function partnerJoined({ name, partnerName, shopName }: { name: string; partnerName: string; shopName: string | null }): MailContent {
  return {
    subject: `${partnerName} entrou na ${shopName}`,
    ...layout({
      name,
      paragraphs: [
        `${partnerName} aceitou o convite e agora é sócio da ${shopName}.`,
        "Cada um continua vendo só o próprio caixa. O que vocês dividem (as contas da barbearia) os dois veem.",
      ],
      button: { label: "Ver sócios", href: appLink("/configuracoes/barbearia") },
      note: "Se você não reconhece essa pessoa, fale com o seu sócio e com o suporte do app.",
    }),
  };
}
