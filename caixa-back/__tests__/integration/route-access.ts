/**
 * Access level of every API route (/api/v1). `routes.test.ts` walks the real
 * router and fails when a route is missing here, has the wrong middlewares for
 * its level, or — for "shop" and "individual" — has no isolation case in
 * `isolation-cases.ts`. A new route therefore cannot ship without saying who
 * may reach it and proving a partner/stranger cannot reach someone else's data.
 *
 * Levels:
 * - public: no session (login, sign-up, e-mail links, invite preview);
 * - auth: signed in, the user's own account (profile, security, LGPD);
 * - admin: platform admin (requireAdmin), names only, never amounts;
 * - shop: requireShopMember; the shop's data, seen by every partner;
 * - individual: requireShopMember; a barber's own data (stage 2 on).
 */
export type AccessLevel = "public" | "auth" | "admin" | "shop" | "individual";

export const ROUTE_ACCESS = {
  "GET /auth/options": "public",
  "POST /auth/login": "public",
  "POST /auth/login/two-factor": "public",
  "POST /auth/logout": "public",
  "POST /auth/demo": "public",
  "POST /auth/register": "public",
  "POST /auth/signup-invite/preview": "public",
  "POST /auth/verify-email": "public",
  "POST /auth/resend-verification": "public",
  "POST /auth/forgot-password": "public",
  "POST /auth/reset-password": "public",
  "POST /auth/confirm-email-change": "public",
  "POST /invites/preview": "public",

  "GET /auth/me": "auth",
  "GET /telegram": "auth",
  "POST /telegram/link": "auth",
  "DELETE /telegram/link": "auth",
  "PATCH /me": "auth",
  "PUT /me/password": "auth",
  "PUT /me/email": "auth",
  "GET /me/sessions": "auth",
  "DELETE /me/sessions": "auth",
  "DELETE /me/sessions/:id": "auth",
  "GET /me/two-factor": "auth",
  "POST /me/two-factor/setup": "auth",
  "POST /me/two-factor/enable": "auth",
  "POST /me/two-factor/disable": "auth",
  "POST /me/two-factor/recovery-codes": "auth",
  "GET /me/export": "auth",
  "DELETE /me": "auth",
  "POST /shop/join": "auth",

  "GET /admin/users": "admin",
  "GET /admin/shops": "admin",
  "POST /admin/users/:id/approve": "admin",
  "DELETE /admin/users/:id": "admin",
  "GET /admin/signup-invites": "admin",
  "POST /admin/signup-invites": "admin",
  "DELETE /admin/signup-invites/:id": "admin",

  "GET /shop": "shop",
  "PATCH /shop": "shop",
  "POST /shop/invite": "shop",
  "DELETE /shop/invite": "shop",
  "POST /shop/leave": "shop",
  "GET /history": "shop",
  "POST /history/:id/undo": "shop",
  "POST /history/:id/undo-from": "shop",

  "GET /services": "shop",
  "POST /services": "shop",
  "PUT /services/order": "shop",
  "PATCH /services/:id": "shop",
  "DELETE /services/:id": "shop",

  "GET /appointments": "individual",
  "GET /appointments/top-services": "individual",
  "GET /clients": "individual",
  "POST /clients": "individual",
  "PATCH /clients/:id": "individual",
  "POST /clients/:id/merge": "individual",
  "GET /onboarding": "individual",
  "GET /reports": "individual",
  "POST /appointments": "individual",
  "GET /appointments/:id": "individual",
  "PUT /appointments/:id": "individual",
  "DELETE /appointments/:id": "individual",
  "GET /pimenta": "individual",
  "GET /pimenta/clients/:id": "individual",
  "POST /pimenta/entries": "individual",
  "PATCH /pimenta/entries/:id": "individual",
  "DELETE /pimenta/entries/:id": "individual",
  "POST /pimenta/payments": "individual",
  "DELETE /pimenta/payments/:id": "individual",

  "GET /shared": "shop",
  "GET /shared/balance": "shop",
  "POST /shared/expenses": "shop",
  "GET /shared/expenses/:id": "shop",
  "PUT /shared/expenses/:id": "shop",
  "DELETE /shared/expenses/:id": "shop",
  "GET /shared/fixed-bills": "shop",
  "POST /shared/fixed-bills": "shop",
  "PATCH /shared/fixed-bills/:id": "shop",
  "DELETE /shared/fixed-bills/:id": "shop",
  "POST /shared/fixed-bills/:id/pay": "shop",
  "POST /shared/fixed-bills/:id/skip": "shop",
  "POST /shared/fixed-bills/:id/unskip": "shop",
  "POST /shared/settlements": "shop",
  "DELETE /shared/settlements/:id": "shop",
} as const satisfies Record<string, AccessLevel>;
