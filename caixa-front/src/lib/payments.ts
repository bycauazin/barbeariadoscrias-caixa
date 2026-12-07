import type { PaymentMethod } from "@/types/api";
import { Banknote, CreditCard, type LucideIcon, QrCode, WalletCards } from "lucide-react";

export type { PaymentMethod };

/** Payment methods, in the order the API and the closing use. No card fee in this version. */
export const PAYMENT_METHODS: readonly { key: PaymentMethod; label: string; icon: LucideIcon }[] = [
  { key: "PIX", label: "Pix", icon: QrCode },
  { key: "CASH", label: "Dinheiro", icon: Banknote },
  { key: "DEBIT", label: "Débito", icon: WalletCards },
  { key: "CREDIT", label: "Crédito", icon: CreditCard },
];

export const paymentLabel = (key: string): string => PAYMENT_METHODS.find((m) => m.key === key)?.label ?? key;

/**
 * How an appointment was paid, short: "Pix", "Pix + Dinheiro", "Cortesia",
 * "Fiado" (nothing paid) or "Pix + fiado" (part left in the Livro da Pimenta).
 */
export function appointmentPayment(a: { paymentMethod: string | null; split: { method: string } | null; courtesy?: boolean; owedCents?: number }): string {
  const owed = (a.owedCents ?? 0) > 0;
  if (!a.paymentMethod) return owed ? "Fiado" : "Cortesia";
  const paid = a.split ? `${paymentLabel(a.paymentMethod)} + ${paymentLabel(a.split.method)}` : paymentLabel(a.paymentMethod);
  return owed ? `${paid} + fiado` : paid;
}
