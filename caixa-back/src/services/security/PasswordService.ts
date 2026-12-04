import { hash, verify, type Options } from "@node-rs/argon2";
import { PASSWORD_PEPPER } from "./secrets.ts";

// Argon2id (the library default) with OWASP-recommended parameters:
// 19 MiB memory, 2 iterations, parallelism 1. Each hash gets its own random
// salt (stored inside the hash string) plus the server pepper (`secret`).
const ARGON2_OPTIONS = Object.freeze({ memoryCost: 19_456, timeCost: 2, parallelism: 1, outputLen: 32 });
const WITH_PEPPER = Object.freeze({ ...ARGON2_OPTIONS, secret: PASSWORD_PEPPER });

async function safeVerify(passwordHash: string, password: string, options: Options): Promise<boolean> {
  try {
    return await verify(passwordHash, password, options);
  } catch {
    return false;
  }
}

class PasswordService {
  private dummy: Promise<string> | undefined;

  hash(password: string): Promise<string> {
    return hash(password, WITH_PEPPER);
  }

  /**
   * Checks a password. Hashes made before AUTH_SECRET existed (no pepper)
   * are still accepted once and flagged, so the caller re-hashes them.
   * A wrong password always costs two verifications, whatever the hash.
   */
  async check(passwordHash: string, password: string): Promise<{ valid: boolean; needsRehash: boolean }> {
    if (await safeVerify(passwordHash, password, WITH_PEPPER)) return { valid: true, needsRehash: false };
    const legacy = await safeVerify(passwordHash, password, ARGON2_OPTIONS);
    return { valid: legacy, needsRehash: legacy };
  }

  /**
   * Hash verified when the e-mail does not exist, so "unknown user" and
   * "wrong password" take comparable time (no user enumeration by timing).
   */
  dummyHash(): Promise<string> {
    this.dummy ??= this.hash(crypto.randomUUID());
    return this.dummy;
  }
}

export default new PasswordService();
