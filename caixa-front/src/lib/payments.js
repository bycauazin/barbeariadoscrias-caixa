import { Banknote, CreditCard, QrCode, WalletCards } from "lucide-react";

/** Payment methods, in the order the API and the closing use. No card fee in this version. */
export const PAYMENT_METHODS = [
  { key: "PIX", label: "Pix", icon: QrCode },
  { key: "CASH", label: "Dinheiro", icon: Banknote },
  { key: "DEBIT", label: "Débito", icon: WalletCards },
  { key: "CREDIT", label: "Crédito", icon: CreditCard },
];

export const paymentLabel = (key) => PAYMENT_METHODS.find((m) => m.key === key)?.label ?? key;
