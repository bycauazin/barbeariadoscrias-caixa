import LoginAttemptDao from "../../daos/LoginAttemptDao.ts";
import { RateLimitError } from "../../shared/errors.ts";

/**
 * Counts actions per key in a time window (sign-up per IP, e-mails per
 * address, wrong two-step codes…). Uses the login_attempts table with a
 * prefixed identifier such as "register-ip:1.2.3.4", so nothing new needs
 * cleaning up.
 */
class RateLimitService {
  /** Throws 429 when `key` already reached `max` in the window (records nothing). */
  async check(key: string, max: number, windowMinutes: number, message = `Muitas tentativas. Aguarde ${windowMinutes} minutos e tente novamente.`) {
    const since = new Date(Date.now() - windowMinutes * 60_000);
    if ((await LoginAttemptDao.countFailuresByIdentifier(key, since)) >= max) {
      throw new RateLimitError(message, windowMinutes * 60);
    }
  }

  /** Counts one action for `key`. */
  record(key: string) {
    return LoginAttemptDao.create({ identifier: key, ipAddress: null, success: false });
  }

  /**
   * Records one action for `key`, or throws 429 when the limit was reached.
   */
  async hit(key: string, max: number, windowMinutes: number, message?: string): Promise<void> {
    await this.check(key, max, windowMinutes, message);
    await this.record(key);
  }
}

export default new RateLimitService();
