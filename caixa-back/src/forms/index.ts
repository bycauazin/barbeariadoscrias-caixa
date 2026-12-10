/**
 * All forms, grouped by resource. Explicit imports (no filesystem
 * auto-import): routes use forms.shop.Update.validate.
 */
import ChangeEmail from "./auth/ChangeEmail.ts";
import ChangePassword from "./auth/ChangePassword.ts";
import EmailOnly from "./auth/EmailOnly.ts";
import Login from "./auth/Login.ts";
import LoginTwoFactor from "./auth/LoginTwoFactor.ts";
import Register from "./auth/Register.ts";
import ResetPassword from "./auth/ResetPassword.ts";
import TokenOnly from "./auth/TokenOnly.ts";
import UpdateProfile from "./auth/UpdateProfile.ts";
import HistoryList from "./history/List.ts";
import ReportQuery from "./report/Query.ts";
import SecurityCode from "./security/Code.ts";
import SecurityCurrentPassword from "./security/CurrentPassword.ts";
import SecurityDeleteAccount from "./security/DeleteAccount.ts";
import SecurityPasswordAndCode from "./security/PasswordAndCode.ts";
import SecuritySessionById from "./security/SessionById.ts";
import ById from "./shared/ById.ts";
import InviteToken from "./shop/InviteToken.ts";
import ShopUpdate from "./shop/Update.ts";
import { ServiceCreate, ServiceReorder, ServiceUpdate } from "./service/Save.ts";
import { AppointmentCreate, AppointmentDay, AppointmentUpdate } from "./appointment/Save.ts";
import { ClientCreate, ClientMerge, ClientRename } from "./client/Save.ts";
import { TabClient, TabEntryCreate, TabEntryUpdate, TabPaymentCreate } from "./tab/Save.ts";
import { SignupInviteById, SignupInviteCreate } from "./admin/SignupInvite.ts";
import { ExpenseCreate, ExpenseUpdate, FixedBillCreate, FixedBillPay, FixedBillSkip, FixedBillUpdate, SettlementCreate, SharedMonth } from "./shared-bills/Save.ts";

const forms = {
  shared: { ById },
  auth: { Login, LoginTwoFactor, Register, EmailOnly, TokenOnly, ResetPassword, UpdateProfile, ChangePassword, ChangeEmail },
  security: {
    CurrentPassword: SecurityCurrentPassword,
    Code: SecurityCode,
    PasswordAndCode: SecurityPasswordAndCode,
    DeleteAccount: SecurityDeleteAccount,
    SessionById: SecuritySessionById,
  },
  shop: { Update: ShopUpdate, InviteToken },
  history: { List: HistoryList },
  admin: { SignupInviteCreate, SignupInviteById },
  service: { Create: ServiceCreate, Update: ServiceUpdate, Reorder: ServiceReorder },
  appointment: { Create: AppointmentCreate, Update: AppointmentUpdate, Day: AppointmentDay },
  client: { Create: ClientCreate, Rename: ClientRename, Merge: ClientMerge },
  tab: { EntryCreate: TabEntryCreate, EntryUpdate: TabEntryUpdate, PaymentCreate: TabPaymentCreate, Client: TabClient },
  report: { Query: ReportQuery },
  bills: {
    Month: SharedMonth,
    ExpenseCreate,
    ExpenseUpdate,
    FixedBillCreate,
    FixedBillUpdate,
    FixedBillPay,
    FixedBillSkip,
    SettlementCreate,
  },
};

export default forms;
