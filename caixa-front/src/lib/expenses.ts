import { Droplets, Lightbulb, type LucideIcon, Package, Scissors, Sparkles, Store, Wifi, Wrench, Receipt } from "lucide-react";
import type { ExpenseCategory } from "@/types/api";

/** Categories of the shop's expenses, in the order the API lists them. */
export const EXPENSE_CATEGORIES: readonly { key: ExpenseCategory; label: string; icon: LucideIcon }[] = [
  { key: "RENT", label: "Aluguel", icon: Store },
  { key: "BLADES", label: "Lâminas e descartáveis", icon: Scissors },
  { key: "PRODUCTS", label: "Produtos", icon: Package },
  { key: "ELECTRICITY", label: "Luz", icon: Lightbulb },
  { key: "WATER", label: "Água", icon: Droplets },
  { key: "INTERNET", label: "Internet", icon: Wifi },
  { key: "CLEANING", label: "Limpeza", icon: Sparkles },
  { key: "MAINTENANCE", label: "Manutenção", icon: Wrench },
  { key: "OTHER", label: "Outros", icon: Receipt },
];

export const categoryOf = (key: string) => EXPENSE_CATEGORIES.find((c) => c.key === key) ?? { key: "OTHER" as const, label: "Outros", icon: Receipt };

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** "2026-12" → "dezembro de 2026" */
export function formatMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${MONTHS[(m ?? 1) - 1]} de ${y}`;
}

/** "2026-12" ± n months. */
export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y ?? 2000, (m ?? 1) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

/** "2026-12-05" → "05/12" */
export const dayMonth = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
