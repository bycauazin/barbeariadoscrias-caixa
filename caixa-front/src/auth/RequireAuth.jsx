import { Navigate, Outlet, useLocation } from "react-router";
import { LoadingScreen } from "@/components/layout/LoadingScreen";
import { ErrorState } from "@/components/ui/States";
import { OFFLINE_MESSAGE } from "@/lib/api";
import { useAuth } from "./AuthProvider";

/**
 * Guards private routes in the UI. This is a convenience only: the real
 * protection is the API, which rejects every request without a valid session.
 */
export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <LoadingScreen label="Verificando sessão…" />;
  }
  // No network when the app opened (installed app, offline): say so instead of sending to the login.
  if (status === "offline") {
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <ErrorState className="w-full max-w-md" error={{ message: OFFLINE_MESSAGE }} onRetry={() => window.location.reload()} />
      </div>
    );
  }
  if (status === "anonymous") {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}
