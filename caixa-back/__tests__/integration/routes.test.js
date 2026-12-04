import { describe, expect, it } from "vitest";
import routes from "../../src/routes/index.js";
import { ISOLATION_CASES } from "./isolation-cases.js";
import { ROUTE_ACCESS } from "./route-access.js";

/** Every route of the API router as { key: "METHOD /path", middlewares: [names] }. */
function listRoutes(router, found = []) {
  for (const layer of router.stack) {
    if (layer.route) {
      const names = layer.route.stack.map((l) => l.handle?.name || l.name || "");
      for (const method of Object.keys(layer.route.methods).filter((m) => layer.route.methods[m] && m !== "_all")) {
        found.push({ key: `${method.toUpperCase()} ${layer.route.path}`, middlewares: names });
      }
    } else if (layer.handle?.stack) {
      listRoutes(layer.handle, found);
    }
  }
  return found;
}

const REQUIRED = {
  public: { has: [], lacks: ["requireAuth", "requireShopMember"] },
  auth: { has: ["requireAuth"], lacks: ["requireShopMember"] },
  admin: { has: ["requireAuth", "requireAdmin"], lacks: [] },
  shop: { has: ["requireAuth", "requireShopMember"], lacks: [] },
  individual: { has: ["requireAuth", "requireShopMember"], lacks: [] },
};

describe("route access map", () => {
  const found = listRoutes(routes);

  it("finds the routes", () => {
    expect(found.length).toBeGreaterThan(30);
  });

  it("every route has an access level, and every listed one exists", () => {
    const keys = found.map((r) => r.key);
    expect(keys.filter((k) => !ROUTE_ACCESS[k])).toEqual([]);
    expect(Object.keys(ROUTE_ACCESS).filter((k) => !keys.includes(k))).toEqual([]);
  });

  it("each route has the middlewares its level needs, in order", () => {
    const wrong = [];
    for (const { key, middlewares } of found) {
      const rule = REQUIRED[ROUTE_ACCESS[key]];
      if (!rule) continue;
      const missing = rule.has.filter((m) => !middlewares.includes(m));
      const extra = rule.lacks.filter((m) => middlewares.includes(m));
      const outOfOrder = middlewares.includes("requireShopMember") && middlewares.indexOf("requireAuth") > middlewares.indexOf("requireShopMember");
      if (missing.length || extra.length || outOfOrder) wrong.push({ key, missing, extra, outOfOrder });
    }
    expect(wrong).toEqual([]);
  });

  it("every shop and individual route has an isolation test", () => {
    const guarded = Object.entries(ROUTE_ACCESS)
      .filter(([, level]) => level === "shop" || level === "individual")
      .map(([key]) => key);
    expect(guarded.filter((k) => !ISOLATION_CASES[k])).toEqual([]);
    expect(Object.keys(ISOLATION_CASES).filter((k) => !guarded.includes(k))).toEqual([]);
  });
});
