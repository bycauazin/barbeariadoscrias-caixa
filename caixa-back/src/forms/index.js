/**
 * All forms, grouped by resource. Explicit imports (no filesystem
 * auto-import): routes use forms.shop.Update.validate.
 */
import ChangeEmail from "./auth/ChangeEmail.js";
import ChangePassword from "./auth/ChangePassword.js";
import EmailOnly from "./auth/EmailOnly.js";
import Login from "./auth/Login.js";
import LoginTwoFactor from "./auth/LoginTwoFactor.js";
import Register from "./auth/Register.js";
import ResetPassword from "./auth/ResetPassword.js";
import TokenOnly from "./auth/TokenOnly.js";
import UpdateProfile from "./auth/UpdateProfile.js";
import HistoryList from "./history/List.js";
import SecurityCode from "./security/Code.js";
import SecurityCurrentPassword from "./security/CurrentPassword.js";
import SecurityDeleteAccount from "./security/DeleteAccount.js";
import SecurityPasswordAndCode from "./security/PasswordAndCode.js";
import SecuritySessionById from "./security/SessionById.js";
import ById from "./shared/ById.js";
import InviteToken from "./shop/InviteToken.js";
import ShopUpdate from "./shop/Update.js";
import { ServiceCreate, ServiceReorder, ServiceUpdate } from "./service/Save.js";
import { AppointmentCreate, AppointmentDay, AppointmentUpdate } from "./appointment/Save.js";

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
  service: { Create: ServiceCreate, Update: ServiceUpdate, Reorder: ServiceReorder },
  appointment: { Create: AppointmentCreate, Update: AppointmentUpdate, Day: AppointmentDay },
};

export default forms;
