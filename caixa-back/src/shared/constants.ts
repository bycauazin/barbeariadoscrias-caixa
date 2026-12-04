/**
 * Domain constants shared by forms, services and DAOs.
 * No imports from other layers, no process.env (see src/shared/README.md).
 * (The Prisma import is types only: it checks the lists match the database enums.)
 */
import type { PaymentMethod } from "@prisma/client";

// ───────────── Auth ─────────────

/** A session unused for this long ends (idle limit). */
export const SESSION_TTL_DAYS = 30;
/** Sessions are extended when less than this many days remain (sliding expiration). */
export const SESSION_RENEW_THRESHOLD_DAYS = 15;
/** No session lives longer than this, even if used every day: then sign in again. */
export const SESSION_MAX_LIFETIME_DAYS = 90;
/** "Last access" of a session is updated at most this often (one write per hour). */
export const SESSION_TOUCH_MINUTES = 60;

/**
 * Demonstration accounts: anyone can open one from the login screen. Each
 * visitor gets their own copy of a fictional person, deleted when they leave
 * or after DEMO_LIFETIME_HOURS. `.invalid` is a reserved domain (no e-mail can
 * reach it) and the password is random, so a demo is never signed in to with
 * a password.
 */
export const DEMO_EMAIL_DOMAIN = "caixa.invalid";
/** The fictional shop: the visitor enters as the first partner and sees only what that partner would see. */
export const DEMO_SHOP = Object.freeze({ name: "Barbearia do Bairro", city: "São Paulo" });
export const DEMO_NAME = "Rafael Lima";
export const DEMO_PARTNER_NAME = "Diego Souza";
export const DEMO_LIFETIME_HOURS = 24;
/** Demos alive at once; opening one more removes the oldest. */
export const DEMO_MAX_ACCOUNTS = 30;
/** Demos one IP can open per window. */
export const DEMO_MAX_PER_IP = 6;
export const DEMO_WINDOW_MINUTES = 60;

/** True for the address of a demonstration account. */
export const isDemoEmail = (email: unknown): boolean => typeof email === "string" && email.endsWith(`@${DEMO_EMAIL_DOMAIN}`);

/** Requests per client IP per minute across the whole API. */
export const API_RATE_LIMIT_PER_MINUTE = 120;

/** Two-step verification. */
export const TWO_FACTOR_LOGIN_TTL_MINUTES = 10;
export const TWO_FACTOR_MAX_FAILURES = 5;
export const TWO_FACTOR_WINDOW_MINUTES = 15;
export const RECOVERY_CODE_COUNT = 10;

/** Login rate limits (failed attempts within the window). */
export const LOGIN_WINDOW_MINUTES = 15;
export const LOGIN_MAX_FAILURES_PER_EMAIL = 5;
export const LOGIN_MAX_FAILURES_PER_IP = 30;

export const PASSWORD_MIN_LENGTH = 10;

/** How long each e-mail link works. */
export const EMAIL_VERIFY_TTL_MINUTES = 24 * 60;
export const PASSWORD_RESET_TTL_MINUTES = 30;
export const EMAIL_CHANGE_TTL_MINUTES = 60;

/** Limits for actions that send e-mails or create accounts (per window). */
export const EMAIL_ACTION_WINDOW_MINUTES = 15;
export const EMAIL_ACTION_MAX_PER_ADDRESS = 3;
export const EMAIL_ACTION_MAX_PER_IP = 20;
export const SIGNUP_WINDOW_MINUTES = 60;
export const SIGNUP_MAX_PER_IP = 5;
export const PASSWORD_MAX_LENGTH = 128;


// ───────────── Shops and partners ─────────────

/** Partners per shop (decision of 2026-11-28; the shared bills already handle more than two). */
export const SHOP_MAX_MEMBERS = 5;
/** "Convidar sócio" links last this long and work once. */
export const INVITE_TTL_DAYS = 7;
/** Opening invite links (preview, sign-up, join) per IP in the window: guessing is pointless, but cheap to limit. */
export const INVITE_MAX_PER_IP = 30;
export const INVITE_WINDOW_MINUTES = 15;
/** Shop names and cities: 2 to 80 characters (CHECK in SQL too). */
export const SHOP_TEXT_MIN = 2;
export const SHOP_TEXT_MAX = 80;

// ───────────── Services and appointments (stage 2) ─────────────

/** Payment methods, in the order the screens show them. No card fee in this version. */
export const PAYMENT_METHODS = Object.freeze(["PIX", "CASH", "DEBIT", "CREDIT"] as const satisfies readonly PaymentMethod[]);
export const PAYMENT_LABELS: Readonly<Record<PaymentMethod, string>> = Object.freeze({ PIX: "Pix", CASH: "Dinheiro", DEBIT: "Débito", CREDIT: "Crédito" });
/** Services in one appointment ("corte + barba + sobrancelha" is 3). */
export const APPOINTMENT_MAX_ITEMS = 10;
/** Services in a shop's list. */
export const SERVICES_MAX = 60;
export const SERVICE_NAME_MAX = 60;
export const CLIENT_NAME_MAX = 60;
export const APPOINTMENT_NOTE_MAX = 200;
/** "Mais usados primeiro" on the launch screen: the barber's own appointments in this window. */
export const TOP_SERVICES_DAYS = 90;
/** How far back an appointment can be launched or moved (forgot to launch last week). */
export const APPOINTMENT_MAX_DAYS_BACK = 400;
