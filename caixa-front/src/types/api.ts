/**
 * What caixa-back answers, derived from the services that produce it
 * (`import type` only: nothing from the back end goes into the bundle).
 * A field renamed in a service breaks `npm run typecheck` here and in the
 * screens that read it, instead of showing `undefined` on the phone.
 *
 * `Json<T>` is the value after JSON.stringify/parse: a Date becomes its ISO
 * string, everything else keeps its shape.
 */
import type AccountSecurityService from "@api/services/AccountSecurityService.ts";
import type AdminService from "@api/services/AdminService.ts";
import type SignupInviteService from "@api/services/SignupInviteService.ts";
import type AppointmentService from "@api/services/AppointmentService.ts";
import type AuthService from "@api/services/AuthService.ts";
import type ClientService from "@api/services/ClientService.ts";
import type HistoryService from "@api/services/HistoryService.ts";
import type ServiceService from "@api/services/ServiceService.ts";
import type ShopService from "@api/services/ShopService.ts";
import type SharedBillsService from "@api/services/SharedBillsService.ts";
import type ReportService from "@api/services/ReportService.ts";
import type OnboardingService from "@api/services/OnboardingService.ts";
import type TelegramService from "@api/services/telegram/TelegramService.ts";
import type TabService from "@api/services/TabService.ts";
import type { AppointmentRequest as AppointmentRequestOf } from "@api/forms/appointment/Save.ts";
import type { EXPENSE_CATEGORIES, PAYMENT_METHODS } from "@api/shared/constants.ts";
import type ShopUpdate from "@api/forms/shop/Update.ts";
import type { TabEntryRequest as TabEntryRequestOf, TabPaymentRequest as TabPaymentRequestOf } from "@api/forms/tab/Save.ts";
import type { FormInput } from "@api/forms/BaseForm.ts";

/** "PIX" | "CASH" | "DEBIT" | "CREDIT" (the database enum, as the API lists it). */
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type Json<T> = T extends Date
  ? string
  : T extends (infer U)[]
    ? Json<U>[]
    : T extends readonly (infer U)[]
      ? readonly Json<U>[]
      : T extends object
        ? { [K in keyof T]: Json<T[K]> }
        : T;

/** The JSON answer of a service method. */
type Out<F extends (...args: never[]) => unknown> = Json<Awaited<ReturnType<F>>>;

/** `{ meta: { success: true }, data }`: every answer that is not 204. */
export type Envelope<T> = { meta: { success: true } & Record<string, unknown>; data: T };

// ───────────── Auth and profile ─────────────
export type PublicUser = Out<typeof AuthService.publicUser>;
export type UserShop = NonNullable<PublicUser["shop"]>;
export type AuthOptions = Out<typeof AuthService.options>;
export type LoginAnswer = { user: PublicUser } | { twoFactorRequired: true; ticket: string };
export type RegisterAnswer = Out<typeof AuthService.register>;
export type VerifyEmailAnswer = Out<typeof AuthService.verifyEmail>;
export type EmailChangeAnswer = Out<typeof AuthService.requestEmailChange>;
export type PasswordChangeAnswer = Out<typeof AuthService.changePassword>;

// ───────────── Security ─────────────
export type SessionList = Out<typeof AccountSecurityService.listSessions>;
export type TwoFactorStatus = Out<typeof AccountSecurityService.twoFactorStatus>;
export type TwoFactorSetup = Out<typeof AccountSecurityService.startTwoFactor>;
export type TwoFactorEnabled = Out<typeof AccountSecurityService.enableTwoFactor>;
export type RecoveryCodes = Out<typeof AccountSecurityService.regenerateRecoveryCodes>;
export type RevokedSessions = Out<typeof AccountSecurityService.revokeOtherSessions>;

// ───────────── Platform admin ─────────────
export type AdminUsers = Out<typeof AdminService.listUsers>;
export type AdminUser = AdminUsers[number];
export type AdminShops = Out<typeof AdminService.listShops>;
export type AdminSignupInvites = Out<typeof SignupInviteService.list>;
export type SignupInviteMade = Out<typeof SignupInviteService.create>;

// ───────────── Shop and partners ─────────────
export type ShopDetails = Out<typeof ShopService.get>;
export type ShopInvite = Out<typeof ShopService.createInvite>;
export type InvitePreview = Out<typeof ShopService.preview>;
export type ShopJoined = { shop: Out<typeof ShopService.join> };
export type ShopUpdateRequest = FormInput<typeof ShopUpdate>;

// ───────────── Services and appointments ─────────────
export type ServiceList = Out<typeof ServiceService.list>;
export type ServiceItem = ServiceList[number];
export type AppointmentDay = Out<typeof AppointmentService.listDay>;
export type Appointment = Out<typeof AppointmentService.get>;
export type TopServices = Out<typeof AppointmentService.topServices>;
export type ClientList = Out<typeof ClientService.list>;
/** What the "Lançar atendimento" sheet sends (the form's input, before the API's defaults). */
export type AppointmentRequest = AppointmentRequestOf;

// ───────────── Livro da Pimenta (fiado, individual) ─────────────
export type TabOverview = Out<typeof TabService.overview>;
export type TabClientRow = TabOverview["clients"][number];
export type TabClientPage = Out<typeof TabService.client>;
export type TabMove = TabClientPage["moves"][number];
export type ReceivedPayment = AppointmentDay["received"][number];
/** "Anotar fiado" and "Recebi", as the screens send them. */
export type TabEntryRequest = TabEntryRequestOf;
export type TabPaymentRequest = TabPaymentRequestOf;

// ───────────── History ─────────────
export type HistoryList = Out<typeof HistoryService.list>;
export type HistoryItem = HistoryList[number];
export type UndoAnswer = Out<typeof HistoryService.undo>;

// ───────────── Contas da barbearia (shared) ─────────────
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type SharedOverview = Out<typeof SharedBillsService.overview>;
export type SharedBalance = Out<typeof SharedBillsService.balance>;
export type SharedExpense = Out<typeof SharedBillsService.getExpense>;
export type MonthBill = SharedOverview["bills"][number];
export type Settlement = SharedOverview["settlements"][number];
export type FixedBillList = Out<typeof SharedBillsService.allBills>;
export type FixedBill = FixedBillList[number];

// ───────────── Reports, onboarding, Telegram ─────────────
export type Report = Out<typeof ReportService.report>;
export type Onboarding = Out<typeof OnboardingService.status>;
export type TelegramStatus = Out<typeof TelegramService.status>;
export type TelegramLink = Out<typeof TelegramService.createLink>;
