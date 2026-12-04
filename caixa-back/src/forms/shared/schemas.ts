import { z } from "zod";
import { isCivilDate } from "../../utils/dateUtils.ts";
import { MAX_CENTS } from "../../utils/moneyUtils.ts";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, SHOP_TEXT_MAX, SHOP_TEXT_MIN } from "../../shared/constants.ts";

/** Integer cents. The API never accepts decimal amounts. */
export const centsSchema = z
  .number({ error: "Informe um valor." })
  .int({ error: "Valor deve estar em centavos (inteiro)." })
  .min(-MAX_CENTS, { error: "Valor fora do limite permitido." })
  .max(MAX_CENTS, { error: "Valor fora do limite permitido." });

export const positiveCentsSchema = centsSchema.refine((v) => v > 0, { error: "O valor deve ser maior que zero." });

/** Calendar date "YYYY-MM-DD". */
export const civilDateSchema = z
  .string({ error: "Informe a data." })
  .refine(isCivilDate, { error: "Data inválida." });

/** Icon identifier (Lucide icon name in kebab-case). */
export const iconSchema = z.string().regex(/^[a-z0-9-]{1,40}$/, { error: "Ícone inválido." });

export const nameSchema = z
  .string({ error: "Informe o nome." })
  .trim()
  .min(1, { error: "Informe o nome." })
  .max(60, { error: "Use no máximo 60 caracteres." });

export const optionalTextSchema = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Use no máximo ${max} caracteres.` })
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

/** Query-string boolean: "true" / "false". */
export const queryBoolean = z
  .enum(["true", "false"])
  .optional()
  .transform((v) => v === "true");

/** Route params `{ id }` (an invalid id becomes 404 in BaseForm). */
export const idParams = z.object({ id: z.uuid() });

export const nonNegativeCentsSchema = centsSchema.refine((v) => v >= 0, { error: "O valor não pode ser negativo." });

export const emailSchema = z
  .string({ error: "Informe o e-mail." })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "E-mail inválido." }).max(254));

/** Token from an e-mail link (32 random bytes, base64url). */
export const linkTokenSchema = z.string({ error: "Link inválido." }).regex(/^[A-Za-z0-9_-]{43}$/, { error: "Link inválido." });

/** The password the user types to confirm a sensitive action. */
export const currentPasswordSchema = z
  .string({ error: "Informe a senha atual." })
  .min(1, { error: "Informe a senha atual." })
  .max(PASSWORD_MAX_LENGTH, { error: "Senha atual incorreta." });

/** 6 digits from the authenticator app, or a recovery code ("abcde-fghjk"). */
export const secondFactorCodeSchema = z
  .string({ error: "Informe o código." })
  .trim()
  .min(1, { error: "Informe o código." })
  .max(20, { error: "Código inválido." });

export const newPasswordSchema = z
  .string({ error: "Informe a senha." })
  .min(PASSWORD_MIN_LENGTH, { error: `A senha precisa ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.` })
  .max(PASSWORD_MAX_LENGTH, { error: `A senha pode ter no máximo ${PASSWORD_MAX_LENGTH} caracteres.` });

/** Shop name or city (2 to 80 characters; CHECK in SQL too). */
export const shopTextSchema = (what: string) =>
  z
    .string({ error: `Informe ${what}.` })
    .trim()
    .min(SHOP_TEXT_MIN, { error: `Informe ${what}.` })
    .max(SHOP_TEXT_MAX, { error: `Use no máximo ${SHOP_TEXT_MAX} caracteres.` });

/** Token from a "convidar sócio" link (32 random bytes, base64url). */
export const inviteTokenSchema = z.string({ error: "Convite inválido." }).regex(/^[A-Za-z0-9_-]{43}$/, { error: "Convite inválido." });
