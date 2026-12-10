import { describe, expect, it } from "vitest";
import { normalizePhone } from "../../src/utils/phoneUtils.ts";

describe("normalizePhone (WhatsApp of a client)", () => {
  it("adds 55 to a Brazilian number typed with the DDD", () => {
    expect(normalizePhone("(21) 99999-8888")).toBe("5521999998888");
    expect(normalizePhone("21 3333-4444")).toBe("552133334444");
  });

  it("keeps a number that already has the country code, without + or dialing zeros", () => {
    expect(normalizePhone("+55 21 99999-8888")).toBe("5521999998888");
    expect(normalizePhone("021 99999-8888")).toBe("5521999998888");
    expect(normalizePhone("00351 912 345 678")).toBe("351912345678");
  });

  it("refuses a number WhatsApp could not open (no DDD, too long, no digits)", () => {
    expect(normalizePhone("99999-8888")).toBeNull();
    expect(normalizePhone("1234567890123456")).toBeNull();
    expect(normalizePhone("sem número")).toBeNull();
  });
});
