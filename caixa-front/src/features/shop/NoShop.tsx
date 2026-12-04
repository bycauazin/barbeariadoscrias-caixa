import { Link2, ShieldCheck } from "lucide-react";
import { Link } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { EmptyState } from "@/components/ui/States";

/**
 * Signed in without a shop (the platform admin, or someone whose invite was
 * not used): the API answers NO_SHOP on every shop route, so the app says
 * what to do instead of showing empty screens.
 */
export function NoShop() {
  const { user } = useAuth();
  if (user?.role === "ADMIN") {
    return (
      <EmptyState
        icon={ShieldCheck}
        title="Você é o admin da plataforma"
        description="Sua conta não faz parte de uma barbearia. Em Admin da plataforma você libera barbearias novas e vê quem usa o app, sem nenhum valor."
        action={
          <Link to="/configuracoes/admin" className="inline-flex min-h-12 items-center rounded-sm bg-accent px-4 font-[600] text-accent-ink hover:bg-accent-hover">
            Abrir Admin da plataforma
          </Link>
        }
      />
    );
  }
  return (
    <EmptyState
      icon={Link2}
      title="Você ainda não faz parte de uma barbearia"
      description="Peça ao seu sócio o link de convite (em Configurações → Barbearia e sócios) e abra o link com esta conta."
    />
  );
}
