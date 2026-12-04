import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/database/prisma.ts";
import { ISOLATION_CASES } from "./isolation-cases.ts";
import { resetDatabase, twoPartnersAndStranger } from "./helpers.ts";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

/**
 * Required: a partner never reaches another partner's individual data, and
 * nobody reaches another shop's data — not even by sending ids directly.
 * One case per shop/individual route (routes.test.js checks none is missing).
 */
describe("isolation between partners and between shops", () => {
  for (const [route, run] of Object.entries(ISOLATION_CASES)) {
    it(route, async () => run(await twoPartnersAndStranger()));
  }

  it("the database refuses an active membership in a second shop", async () => {
    const { b, shop2 } = await twoPartnersAndStranger();
    await expect(prisma.shopMember.create({ data: { shopId: shop2.id, userId: b.user.id } })).rejects.toMatchObject({ code: "P2002" });
  });

  it("after leaving, the same user can be a partner somewhere else (one active shop at a time)", async () => {
    const { b, shop1, shop2 } = await twoPartnersAndStranger();
    await prisma.shopMember.updateMany({ where: { shopId: shop1.id, userId: b.user.id }, data: { leftAt: new Date() } });
    await expect(prisma.shopMember.create({ data: { shopId: shop2.id, userId: b.user.id } })).resolves.toBeTruthy();
    expect((await b.agent.get("/api/v1/auth/me")).body.data.user.shop.id).toBe(shop2.id);
  });
});
