import { describe, expect, it } from "vitest";
import routes from "../../src/routes/index.ts";
import { ISOLATION_CASES } from "./isolation-cases.ts";
import { ROUTE_ACCESS } from "./route-access.ts";

/**
 * The parts of Express's router this test walks. Express does not publish
 * these types (they are internals), so they are described here.
 */
type Layer = {
  name?: string;
  handle?: { name?: string; stack?: Layer[] };
  route?: { path: string; methods: Record<string, boolean>; stack: Layer[] };
};
type FoundRoute = { key: string; middlewares: string[] };
type Level = (typeof ROUTE_ACCESS)[keyof typeof ROUTE_ACCESS];

/** Every route of the API router as { key: "METHOD /path", middlewares: [names] }. */
function listRoutes(router: { stack: Layer[] }, found: FoundRoute[] = []): FoundRoute[] {
  for (const layer of router.stack) {
    const route = layer.route;
    if (route) {
      const names = route.stack.map((l) => l.handle?.name || l.name || "");
      for (const method of Object.keys(route.methods).filter((m) => route.methods[m] && m !== "_all")) {
        found.push({ key: `${method.toUpperCase()} ${route.path}`, middlewares: names });
      }
    } else if (layer.handle?.stack) {
      listRoutes({ stack: layer.handle.stack }, found);
    }
  }
  return found;
}

const REQUIRED: Record<Level, { has: string[]; lacks: string[] }> = {
  public: { has: [], lacks: ["requireAuth", "requireShopMember"] },
  auth: { has: ["requireAuth"], lacks: ["requireShopMember"] },
  admin: { has: ["requireAuth", "requireAdmin"], lacks: [] },
  shop: { has: ["requireAuth", "requireShopMember"], lacks: [] },
  individual: { has: ["requireAuth", "requireShopMember"], lacks: [] },
};

describe("route access map", () => {
  const found = listRoutes(routes as unknown as { stack: Layer[] });
  const access: Record<string, Level | undefined> = ROUTE_ACCESS;
  const isolation: Record<string, unknown> = ISOLATION_CASES;

  it("finds the routes", () => {
    expect(found.length).toBeGreaterThan(30);
  });

  it("every route has an access level, and every listed one exists", () => {
    const keys = found.map((r) => r.key);
    expect(keys.filter((k) => !access[k])).toEqual([]);
    expect(Object.keys(ROUTE_ACCESS).filter((k) => !keys.includes(k))).toEqual([]);
  });

  it("each route has the middlewares its level needs, in order", () => {
    const wrong: unknown[] = [];
    for (const { key, middlewares } of found) {
      const level = access[key];
      const rule = level ? REQUIRED[level] : undefined;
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
    expect(guarded.filter((k) => !isolation[k])).toEqual([]);
    expect(Object.keys(ISOLATION_CASES).filter((k) => !guarded.includes(k))).toEqual([]);
  });
});
