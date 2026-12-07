import type { ComponentType } from "react";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { AuthProvider } from "@/auth/AuthProvider";
import { RequireAuth } from "@/auth/RequireAuth";
import { AppLayout } from "@/components/layout/AppLayout";
import { LoadingScreen } from "@/components/layout/LoadingScreen";
import { ToastProvider } from "@/components/ui/Toast";
import { NotFoundPage } from "@/pages/NotFoundPage";

/** Loads a route's component on demand (one chunk per screen). */
const page =
  <M, K extends keyof M>(loader: () => Promise<M>, exportName: K) =>
  async () => ({ Component: (await loader())[exportName] as ComponentType });

// While a screen's code loads on the first visit: the logo loading screen.
const router = createBrowserRouter(
  [
    // Public presentation: always shown at "/", signed in or not (no personal data on it).
    { path: "/", lazy: page(() => import("@/pages/LandingPage"), "LandingPage") },
    // Signed-out screens.
    { path: "/login", lazy: page(() => import("@/pages/LoginPage"), "LoginPage") },
    { path: "/criar-conta", lazy: page(() => import("@/pages/SignupPage"), "SignupPage") },
    { path: "/esqueci-senha", lazy: page(() => import("@/pages/PasswordPages"), "ForgotPasswordPage") },
    { path: "/redefinir-senha", lazy: page(() => import("@/pages/PasswordPages"), "ResetPasswordPage") },
    // Links from the e-mails and the invite (work signed in or not).
    { path: "/confirmar-email", lazy: page(() => import("@/pages/EmailLinkPages"), "VerifyEmailPage") },
    { path: "/confirmar-novo-email", lazy: page(() => import("@/pages/EmailLinkPages"), "ConfirmEmailChangePage") },
    { path: "/convite", lazy: page(() => import("@/features/shop/InvitePage"), "InvitePage") },
    { path: "/cadastro", lazy: page(() => import("@/pages/SignupLinkPage"), "SignupLinkPage") },
    {
      element: <RequireAuth />,
      children: [
        {
          element: <AppLayout />,
          HydrateFallback: LoadingScreen,
          children: [
            { path: "hoje", lazy: page(() => import("@/features/today/TodayPage"), "TodayPage") },
            { path: "resumo", lazy: page(() => import("@/features/summary/SummaryPage"), "SummaryPage") },
            { path: "pimenta", lazy: page(() => import("@/features/pimenta/PimentaPage"), "PimentaPage") },
            { path: "contas", lazy: page(() => import("@/features/bills/BillsPage"), "BillsPage") },
            { path: "relatorios", lazy: page(() => import("@/features/reports/ReportsPage"), "ReportsPage") },
            { path: "clientes", lazy: page(() => import("@/features/clients/ClientsPage"), "ClientsPage") },
            { path: "ajuda", lazy: page(() => import("@/features/help/HelpPage"), "HelpPage") },
            // Set-up screens, used once in a while, live under Configurações.
            {
              path: "configuracoes",
              lazy: page(() => import("@/features/settings/SettingsLayout"), "SettingsLayout"),
              children: [
                { index: true, element: <Navigate to="/configuracoes/servicos" replace /> },
                { path: "servicos", lazy: page(() => import("@/features/services/ServicesSettings"), "ServicesSettings") },
                { path: "contas-fixas", lazy: page(() => import("@/features/bills/FixedBillsSettings"), "FixedBillsSettings") },
                { path: "telegram", lazy: page(() => import("@/features/settings/TelegramSettings"), "TelegramSettings") },
                { path: "barbearia", lazy: page(() => import("@/features/shop/ShopSettings"), "ShopSettings") },
                { path: "historico", lazy: page(() => import("@/features/settings/HistorySettings"), "HistorySettings") },
                { path: "perfil", lazy: page(() => import("@/features/settings/ProfileSettings"), "ProfileSettings") },
                { path: "seguranca", lazy: page(() => import("@/features/settings/SecuritySettings"), "SecuritySettings") },
                { path: "instalar", lazy: page(() => import("@/features/settings/InstallSettings"), "InstallSettings") },
                { path: "admin", lazy: page(() => import("@/features/settings/AdminSettings"), "AdminSettings") },
              ],
            },
            { path: "*", element: <NotFoundPage /> },
          ],
        },
      ],
    },
  ].map((route) => ({ HydrateFallback: LoadingScreen, ...route })),
);

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </ToastProvider>
  );
}
