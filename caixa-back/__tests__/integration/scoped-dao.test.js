import { describe, expect, it } from "vitest";
import { IndividualDao, MissingScopeError, ShopDataDao } from "../../src/daos/ScopedDao.js";

/** A fake transaction whose delegate records every query it gets. */
function fakeTx() {
  const calls = [];
  const delegate = new Proxy({}, { get: (_t, op) => async (args) => (calls.push({ op, args }), op.startsWith("find") || op === "count" ? [] : {}) });
  return { calls, tx: { thing: delegate } };
}

const scope = { shopId: "shop-1", userId: "user-a" };

describe("scoped DAOs fail closed", () => {
  it("individual queries always filter by shop AND user, whatever the caller passes", async () => {
    const { calls, tx } = fakeTx();
    const dao = new IndividualDao("thing");
    await dao.findAll(scope, { where: { userId: "user-b", shopId: "shop-2" } }, { tx });
    await dao.find(scope, "id-1", { tx });
    await dao.create(scope, { name: "x", userId: "user-b", shopId: "shop-2" }, { tx });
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
    const dao = new ShopDataDao("thing");
    await dao.findAll(scope, { where: { shopId: "shop-2" } }, { tx });
    await dao.update(scope, "id-1", { name: "y" }, { tx });
    expect(calls.map((c) => c.args.where)).toEqual([{ shopId: "shop-1" }, { id_shopId: { id: "id-1", shopId: "shop-1" } }]);
  });

  it("throws instead of querying without a full scope", async () => {
    const { calls, tx } = fakeTx();
    const individual = new IndividualDao("thing");
    const shop = new ShopDataDao("thing");
    for (const bad of [undefined, null, {}, { userId: "user-a" }, { shopId: "" }, { shopId: "shop-1" }]) {
      await expect(async () => individual.findAll(bad, {}, { tx })).rejects.toBeInstanceOf(MissingScopeError);
    }
    for (const bad of [undefined, {}, { userId: "user-a" }]) {
      await expect(async () => shop.findAll(bad, {}, { tx })).rejects.toBeInstanceOf(MissingScopeError);
    }
    expect(calls).toEqual([]);
  });
});
