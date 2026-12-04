import { House, type LucideIcon, Settings } from "lucide-react";

/**
 * Main navigation: only what is used every day. It grows with the stages
 * (Contas da barbearia in stage 4, Relatórios in stage 5). Set-up screens
 * (serviços, barbearia e sócios, perfil, segurança) live under Configurações.
 */
export const NAV_ITEMS: readonly { to: string; label: string; short: string; icon: LucideIcon }[] = [
  { to: "/hoje", label: "Hoje", short: "Hoje", icon: House },
  { to: "/configuracoes", label: "Configurações", short: "Ajustes", icon: Settings },
];
