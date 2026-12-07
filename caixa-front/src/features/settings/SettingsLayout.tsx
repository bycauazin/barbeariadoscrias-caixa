import { CalendarClock, History, MessageCircle, Scissors, ShieldCheck, Smartphone, Store, UserRound, Users } from "lucide-react";
import { useEffect, useRef } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { HelpTip } from "@/components/ui/Help";
import { cn } from "@/lib/cn";

/** Set-up screens: things you register once and touch now and then. */
const TABS = [
  { to: "/configuracoes/servicos", label: "Serviços", icon: Scissors },
  { to: "/configuracoes/contas-fixas", label: "Contas fixas", icon: CalendarClock },
  { to: "/configuracoes/barbearia", label: "Barbearia e sócios", icon: Store },
  { to: "/configuracoes/telegram", label: "Telegram", icon: MessageCircle },
  { to: "/configuracoes/historico", label: "Histórico", icon: History },
  { to: "/configuracoes/perfil", label: "Perfil e senha", icon: UserRound },
  { to: "/configuracoes/seguranca", label: "Segurança e dados", icon: ShieldCheck },
  { to: "/configuracoes/instalar", label: "Instalar app", icon: Smartphone },
];

/** Platform admins only: new shops wait here to be let in. */
const ADMIN_TABS = [{ to: "/configuracoes/admin", label: "Admin da plataforma", icon: Users }];

export function SettingsLayout() {
  const { user } = useAuth();
  const tabs = user?.role === "ADMIN" && !user?.demo ? [...TABS, ...ADMIN_TABS] : TABS;
  const { pathname } = useLocation();
  const navRef = useRef<HTMLElement>(null);
  // Phone row: keep the open tab in view (the last tabs sit past the screen's edge).
  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLElement>("a[aria-current=page]");
    if (nav && active && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: active.offsetLeft - 16, behavior: "smooth" });
  }, [pathname]);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="label flex items-center gap-0.5">
            Configurações
            <HelpTip about="Configurações">O que você mexe de vez em quando. No dia a dia, use a tela Hoje.</HelpTip>
          </p>
        </div>
      </div>
      {/* Phone: one row that scrolls sideways. From md up: a column on the left, the screen on the right. */}
      <div className="flex flex-col gap-6 md:grid md:grid-cols-[210px_minmax(0,1fr)] md:items-start md:gap-8">
        <nav
          ref={navRef}
          aria-label="Seções de configurações"
          className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 md:sticky md:top-24 md:overflow-visible [&::-webkit-scrollbar]:hidden"
        >
          <ul className="flex w-max gap-1 rounded-sm bg-sunk p-1 md:w-full md:flex-col">
            {tabs.map((tab) => (
              <li key={tab.to}>
                <NavLink
                  to={tab.to}
                  className={({ isActive }) =>
                    cn(
                      "flex min-h-11 items-center gap-2 rounded-sm px-3 text-[14px] whitespace-nowrap transition-colors",
                      isActive ? "bg-paper font-[580] text-ink shadow-sm" : "text-muted hover:text-ink",
                    )
                  }
                >
                  <tab.icon className="size-4 shrink-0" aria-hidden />
                  {tab.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
