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
