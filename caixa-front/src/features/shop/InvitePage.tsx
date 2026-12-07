import { ArrowRight, Store } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { AuthFooter, AuthNotice, AuthShell, authLink } from "@/components/layout/AuthShell";
import { Button } from "@/components/ui/Button";
import { HelpTip } from "@/components/ui/Help";
import { Spinner } from "@/components/ui/States";
import { api } from "@/lib/api";
import { clearLinkToken, readLinkToken } from "@/lib/link-token";
import type { InvitePreview, ShopJoined } from "@/types/api";

/**
 * /convite#token=…: the "convidar sócio" link. Shows which shop it is for,
 * then, depending on who opens it:
 * - signed out: create an account through it (the token goes to the sign-up
 *   in the router state, never in the address) or sign in first;
 * - signed in without a shop: "Entrar na barbearia";
 * - signed in with a shop: nothing to do (one shop per account).
 * The token leaves the address bar as soon as it is read.
 */
export function InvitePage() {
  const { status, user, setUser } = useAuth();
  const navigate = useNavigate();
  const [token] = useState(readLinkToken);
  const [shop, setShop] = useState<InvitePreview | null>(null);
  const [error, setError] = useState<string | null>(token ? null : "Este link está incompleto. Peça um novo ao seu sócio.");
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    clearLinkToken();
    if (!token) return;
    api<InvitePreview>("/invites/preview", { method: "POST", body: { token } })
      .then((res) => setShop(res.data))
      .catch((e: Error) => setError(e.message)); // api() throws ApiError (an Error)
  }, [token]);

  async function join() {
    setJoining(true);
    try {
      const res = await api<ShopJoined>("/shop/join", { method: "POST", body: { token } });
      setUser((current) => current && { ...current, shop: res.data.shop });
      navigate("/hoje", { replace: true });
    } catch (e) {
      setError((e as Error).message);
      setJoining(false);
    }
  }

  const shopName = shop?.shopName;
  return (
    <AuthShell eyebrow="convite de sócio" title={shopName ? `Entrar na ${shopName}` : "Convite de sócio"}>
      {error ? (
        <>
          <AuthNotice tone="error">{error}</AuthNotice>
          <AuthFooter>
            <Link to="/" className={authLink}>
              Voltar para o início
            </Link>
          </AuthFooter>
        </>
      ) : !shop || status === "loading" ? (
        <Spinner className="mt-8" />
      ) : (
        <>
          <p className="mt-5 flex items-start gap-2 text-[15px] text-ink-2">
            <Store className="mt-1 size-4 shrink-0 text-muted" aria-hidden />
            <span>
              Você foi convidado para ser sócio da <strong className="font-[600]">{shopName}</strong>, em {shop.shopCity}.
              <HelpTip about="ser sócio" align="end">
                Os sócios dividem as contas da barbearia e veem o que cada um pagou. O caixa de cada um, os clientes e os relatórios são só seus.
              </HelpTip>
            </span>
          </p>

          {status === "authenticated" && user?.shop ? (
            <AuthNotice tone="warn">
              Sua conta já faz parte da {user.shop.name}. Cada conta participa de uma barbearia só.
            </AuthNotice>
          ) : status === "authenticated" ? (
            <Button size="lg" className="group mt-7 w-full justify-between" loading={joining} onClick={join}>
              Entrar na barbearia
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
            </Button>
          ) : (
            <>
              <Button size="lg" className="group mt-7 w-full justify-between" onClick={() => navigate("/criar-conta", { state: { inviteToken: token, shopName } })}>
                Criar minha conta
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
              </Button>
              <AuthFooter>
                Já tem conta? Entre e abra o link de novo.{" "}
                <Link to="/login" className={authLink}>
                  Entrar
                </Link>
              </AuthFooter>
            </>
          )}
        </>
      )}
    </AuthShell>
  );
}
