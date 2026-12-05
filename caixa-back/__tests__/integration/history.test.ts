import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/database/prisma.ts";
import HistoryService from "../../src/services/HistoryService.ts";
import type { Shop } from "@prisma/client";
import type { Change } from "../../src/shared/history.ts";
import { ORIGIN, resetDatabase, twoPartnersAndStranger, type TestUser } from "./helpers.ts";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const rename = (member: TestUser, body: object) => member.agent.patch("/api/v1/shop").set("Origin", ORIGIN).send(body);
const shopHistory = async (member: TestUser) => (await member.agent.get("/api/v1/history?scope=shop")).body.data;
const undo = (member: TestUser, id: string | undefined, path = "undo") => member.agent.post(`/api/v1/history/${id}/${path}`).set("Origin", ORIGIN).send();

describe("Histórico of the shop", () => {
  it("records each change in words; every partner sees it, with its author", async () => {
    const { a, b } = await twoPartnersAndStranger();
    const res = await rename(a, { name: "Barbearia dos Crias", city: "Osasco" });
    const id = res.headers["x-history-action"];

    const seenByB = await shopHistory(b);
    expect(seenByB).toEqual([
      {
        id,
        scope: "SHOP",
        summary: "Mudou o nome da barbearia de “Barbearia Um” para “Barbearia dos Crias” e a cidade de “São Paulo” para “Osasco”",
        createdAt: expect.any(String),
        undoneAt: null,
        author: { name: "Ana Sócia", isMe: false },
        canUndo: false,
        changes: 1,
        sharedBills: false,
      },
    ]);
    expect((await shopHistory(a))[0]).toMatchObject({ author: { isMe: true }, canUndo: true });
    // Shop actions are not anyone's individual history.
    expect((await a.agent.get("/api/v1/history")).body.data).toEqual([]);
  });

  it("only the author undoes it; the other partner gets a clear refusal", async () => {
    const { a, b } = await twoPartnersAndStranger();
    const id = (await rename(a, { name: "Crias" })).headers["x-history-action"];

    const byB = await undo(b, id);
    expect(byB.status).toBe(403);
    expect(byB.body.message).toMatch(/Só quem fez/);
    expect((await undo(b, id, "undo-from")).status).toBe(403);

    const byA = await undo(a, id);
    expect(byA.status).toBe(200);
    expect((await b.agent.get("/api/v1/shop")).body.data.name).toBe("Barbearia Um");
    expect((await shopHistory(b))[0].undoneAt).not.toBeNull();
    expect((await undo(a, id)).status).toBe(409); // already undone
  });

  it("a later change by the other partner blocks undoing, naming who did it", async () => {
    const { a, b } = await twoPartnersAndStranger();
    const id = (await rename(a, { name: "Crias" })).headers["x-history-action"];
    await rename(b, { name: "Crias do Bruno" });

    const res = await undo(a, id);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/Bruno Sócio mexeu nos mesmos dados depois/);
    // "Desfazer tudo a partir daqui" never undoes another partner's action.
    expect((await undo(a, id, "undo-from")).status).toBe(409);
    expect((await a.agent.get("/api/v1/shop")).body.data.name).toBe("Crias do Bruno");
  });

  it("undoes the author's own later actions with “desfazer tudo a partir daqui”", async () => {
    const { a } = await twoPartnersAndStranger();
    const first = (await rename(a, { name: "Crias" })).headers["x-history-action"];
    await rename(a, { name: "Crias 2" });
    const res = await undo(a, first, "undo-from");
    expect(res.status).toBe(200);
    expect(res.body.data.undone).toHaveLength(2);
    expect((await a.agent.get("/api/v1/shop")).body.data.name).toBe("Barbearia Um");
  });

  it("another shop sees nothing and gets 404 trying to undo", async () => {
    const { a, c } = await twoPartnersAndStranger();
    const id = (await rename(a, { name: "Crias" })).headers["x-history-action"];
    expect(await shopHistory(c)).toEqual([]);
    expect((await undo(c, id)).status).toBe(404);
    expect((await undo(c, id, "undo-from")).status).toBe(404);
  });

  it("refuses to save a row of another shop or (individual) of another user", async () => {
    const { a, b, shop1, shop2 } = await twoPartnersAndStranger();
    const row = (shop: Shop): Change => ({ model: "shop", id: shop.id, before: { id: shop.id, name: "x" }, after: { id: shop.id, name: "y" } });
    await expect(HistoryService.save("SHOP", { userId: a.user.id, authorName: "A", shopId: shop1.id }, [row(shop2)])).rejects.toThrow(/another shop/);
    const individual: Change = { model: "appointment", id: "x", before: null, after: { id: "x", shopId: shop1.id, userId: b.user.id } };
    await expect(HistoryService.save("INDIVIDUAL", { userId: a.user.id, authorName: "A", shopId: shop1.id }, [individual])).rejects.toThrow(/another user/);
    await expect(HistoryService.save(null, { userId: a.user.id, authorName: "A", shopId: shop1.id }, [row(shop1)])).rejects.toThrow(/scope/);
  });

  it("the database refuses an individual action without its owner", async () => {
    const { shop1 } = await twoPartnersAndStranger();
    await expect(prisma.historyAction.create({ data: { scope: "INDIVIDUAL", shopId: shop1.id, summary: "x", changes: [] } })).rejects.toThrow();
  });
});
