import { ChartColumn, HandCoins, House, type LucideIcon, Settings, Users } from "lucide-react";

/**
 * Main navigation: only what is used every day. Set-up screens (serviços,
 * contas fixas, barbearia e sócios, Telegram, perfil, segurança) live under
 * Configurações.
 */
export const NAV_ITEMS: readonly { to: string; label: string; short: string; icon: LucideIcon }[] = [
  { to: "/hoje", label: "Hoje", short: "Hoje", icon: House },
  { to: "/contas", label: "Contas da barbearia", short: "Contas", icon: HandCoins },
  { to: "/relatorios", label: "Relatórios", short: "Relatórios", icon: ChartColumn },
  { to: "/clientes", label: "Clientes", short: "Clientes", icon: Users },
  { to: "/configuracoes", label: "Configurações", short: "Ajustes", icon: Settings },
];
