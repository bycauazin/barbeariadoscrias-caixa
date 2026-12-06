import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { AuthFooter, AuthNotice, AuthShell, authLink } from "@/components/layout/AuthShell";
import { Spinner } from "@/components/ui/States";
import { api } from "@/lib/api";
import { clearLinkToken, readLinkToken } from "@/lib/link-token";

/**
 * /cadastro#token=…: a "link de cadastro" made by the platform admin. Checks
 * that it still works, then opens "Criar conta" for a new shop with the
 * token in the router state (never in the address). Works with the public
 * sign-up closed. The token leaves the address bar as soon as it is read.
 */
export function SignupLinkPage() {
  const { status } = useAuth();
  const navigate = useNavigate();
  const [token] = useState(readLinkToken);
  const [error, setError] = useState<string | null>(token ? null : "Este link está incompleto. Peça um novo a quem te mandou.");

  useEffect(() => {
    clearLinkToken();
    if (!token || status !== "anonymous") return;
    api("/auth/signup-invite/preview", { method: "POST", body: { token } })
      .then(() => navigate("/criar-conta", { replace: true, state: { signupToken: token } }))
      .catch((e: Error) => setError(e.message)); // api() throws ApiError (an Error)
  }, [token, status, navigate]);

  return (
    <AuthShell eyebrow="link de cadastro" title="Criar conta">
      {status === "authenticated" ? (
        <>
          <AuthNotice tone="warn">Você já está conectado com uma conta. Para usar este link, saia primeiro e abra o link de novo.</AuthNotice>
          <AuthFooter>
            <Link to="/hoje" className={authLink}>
              Ir para o app
            </Link>
          </AuthFooter>
        </>
      ) : error ? (
        <>
          <AuthNotice tone="error">{error}</AuthNotice>
          <AuthFooter>
            <Link to="/" className={authLink}>
              Voltar para o início
            </Link>
          </AuthFooter>
        </>
      ) : (
        <Spinner className="mt-8" />
      )}
    </AuthShell>
  );
}
