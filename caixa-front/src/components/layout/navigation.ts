import { ChartColumn, HandCoins, House, LayoutGrid, type LucideIcon, Users } from "lucide-react";

/**
 * Main navigation: only what is used every day. Set-up screens (serviços,
 * contas fixas, barbearia e sócios, Telegram, perfil, segurança) live under
 * Configurações, in the account menu (top right). The Livro da Pimenta opens
 * from Resumo and from Hoje.
 */
export const NAV_ITEMS: readonly { to: string; label: string; short: string; icon: LucideIcon }[] = [
  { to: "/hoje", label: "Hoje", short: "Hoje", icon: House },
  { to: "/resumo", label: "Resumo", short: "Resumo", icon: LayoutGrid },
  { to: "/contas", label: "Contas da barbearia", short: "Contas", icon: HandCoins },
  { to: "/relatorios", label: "Relatórios", short: "Relatórios", icon: ChartColumn },
  { to: "/clientes", label: "Clientes", short: "Clientes", icon: Users },
];
