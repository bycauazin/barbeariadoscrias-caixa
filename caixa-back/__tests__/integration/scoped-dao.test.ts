import { describe, expect, it } from "vitest";
import { IndividualDao, MissingScopeError, ShopDataDao, type Scope, type ShopScope } from "../../src/daos/ScopedDao.ts";
import type { Tx } from "../../src/database/types.ts";

type Call = { op: string; args: { where?: unknown; data?: unknown } };

/**
 * A fake transaction whose `client` delegate records every query it gets
 * (any model would do: the bases only add the scope to what they are given).
 */
function fakeTx() {
  const calls: Call[] = [];
  const delegate = new Proxy(
    {},
    { get: (_t, op) => async (args: Call["args"]) => (calls.push({ op: String(op), args }), String(op).startsWith("find") || op === "count" ? [] : {}) },
  );
  // Only the delegate is used, so the fake stands in for a whole transaction.
  return { calls, tx: { client: delegate } as unknown as Tx };
}

const scope = { shopId: "shop-1", userId: "user-a" };

describe("scoped DAOs fail closed", () => {
  it("individual queries always filter by shop AND user, whatever the caller passes", async () => {
    const { calls, tx } = fakeTx();
    const dao = new IndividualDao("client");
    await dao.findAll(scope, { where: { userId: "user-b", shopId: "shop-2" } }, { tx });
    await dao.find(scope, "id-1", { tx });
    // A caller sneaking another owner into the data (the type leaves these columns out; JavaScript would not).
    const sneaky = { name: "x", userId: "user-b", shopId: "shop-2" };
    await dao.create(scope, sneaky, { tx });
    await dao.update(scope, "id-1", { name: "y" }, { tx });
    await dao.delete(scope, "id-1", { tx });
    await dao.deleteMany(scope, { userId: "user-b" }, { tx });
    expect(calls.map((c) => c.args.where ?? c.args.data)).toEqual([
      { userId: "user-a", shopId: "shop-1" },
      { id: "id-1", shopId: "shop-1", userId: "user-a" },
      { name: "x", userId: "user-a", shopId: "shop-1" },
      { id_shopId_userId: { id: "id-1", shopId: "shop-1", userId: "user-a" } },
      { id_shopId_userId: { id: "id-1", shopId: "shop-1", userId: "user-a" } },
      { userId: "user-a", shopId: "shop-1" },
    ]);
  });

  it("shop queries always filter by the requester's shop", async () => {
    const { calls, tx } = fakeTx();
    const dao = new ShopDataDao("client");
    await dao.findAll(scope, { where: { shopId: "shop-2" } }, { tx });
    await dao.update(scope, "id-1", { name: "y" }, { tx });
    expect(calls.map((c) => c.args.where)).toEqual([{ shopId: "shop-1" }, { id_shopId: { id: "id-1", shopId: "shop-1" } }]);
  });

  it("throws instead of querying without a full scope", async () => {
    const { calls, tx } = fakeTx();
    const individual = new IndividualDao("client");
    const shop = new ShopDataDao("client");
    for (const bad of [undefined, null, {}, { userId: "user-a" }, { shopId: "" }, { shopId: "shop-1" }]) {
      await expect(async () => individual.findAll(bad as unknown as Scope, {}, { tx })).rejects.toBeInstanceOf(MissingScopeError);
    }
    for (const bad of [undefined, {}, { userId: "user-a" }]) {
      await expect(async () => shop.findAll(bad as unknown as ShopScope, {}, { tx })).rejects.toBeInstanceOf(MissingScopeError);
    }
    expect(calls).toEqual([]);
  });

  it("does not compile without a full scope (checked by npm run typecheck)", () => {
    const individual = new IndividualDao("client");
    const shop = new ShopDataDao("service");
    // Never called: these lines only exist for the type checker.
    const calls = [
      // @ts-expect-error a scope is required
      () => individual.findAll(undefined),
      // @ts-expect-error an individual query needs the user too
      () => individual.findAll({ shopId: "shop-1" }),
      // @ts-expect-error a shop query needs the shop
      () => shop.findAll({ userId: "user-a" }),
      // @ts-expect-error a scope is required
      () => shop.count(null),
    ];
    expect(calls).toHaveLength(4);
  });
});
