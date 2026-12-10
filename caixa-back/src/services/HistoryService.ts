import type { HistoryAction, HistoryScope, Prisma } from "@prisma/client";
import HistoryDao from "../daos/HistoryDao.ts";
import { withTransaction } from "../database/transaction.ts";
import type { Row, Tx } from "../database/types.ts";
import SettlementDao from "../daos/SettlementDao.ts";
import { EXPENSE_CATEGORY_LABELS, PAYMENT_LABELS } from "../shared/constants.ts";
import { ConflictError, ForbiddenError, NotFoundError, prismaErrorCode } from "../shared/errors.ts";
import { SHARED_BILL_MODELS, type Change, type HistoryRow, type TrackedModel } from "../shared/history.ts";
import type { Scope } from "../shared/scope.ts";
import { paymentText } from "../utils/appointmentUtils.ts";
import { formatBRL } from "../utils/moneyUtils.ts";

const LIST_LIMIT = 60;
/** "2026-12-04" (or a Date of a civil day, as recorded) → "04/12". */
const dayMonth = (value: unknown): string => {
  const iso = new Date(value as string | Date).toISOString();
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
};
const brDate = (date: Date) =>
  new Date(date).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", "");

/** Fields that are not restored on an update (they describe the row itself). */
const KEEP_ON_UPDATE = new Set(["id", "createdAt", "updatedAt"]);

/** Shop of a recorded row: the `shop` row is the shop itself. */
const shopOfRow = (model: TrackedModel, row: HistoryRow): unknown => (model === "shop" ? row.id : row.shopId);

/** A recorded change, with the rows typed as the table they came from (recording keeps them as they were read). */
type ChangeOf<M extends TrackedModel> = { model: M; id: string; before: Row<M> | null; after: Row<M> | null };
type ChangesOf = <M extends TrackedModel>(model: M) => ChangeOf<M>[];

/**
 * The changes stored in an action. The column is JSON written by `save` from
 * `Change[]` only, so it is read back as that.
 */
const storedChanges = (action: HistoryAction): Change[] => action.changes as unknown as Change[];

/**
 * One sentence per model, from the rows an action touched. Each stage adds
 * the describers of its tables; the first that answers wins.
 */
const DESCRIBERS: Array<(of: ChangesOf) => string | null> = [
  (of) => {
    const change = of("shop")[0];
    if (!change?.before || !change.after) return null;
    const { before: b, after: a } = change;
    const parts: string[] = [];
    if (b.name !== a.name) parts.push(`o nome da barbearia de “${b.name}” para “${a.name}”`);
    if (b.city !== a.city) parts.push(`a cidade de “${b.city}” para “${a.city}”`);
    return parts.length ? `Mudou ${parts.join(" e ")}` : "Editou a barbearia";
  },
  // Clientes (individual): renamed, or joined into another (its visits moved too).
  (of) => {
    const change = of("client")[0];
    if (!change) return null;
    if (!change.before) return change.after ? `Cadastrou o cliente “${change.after.name}”` : null;
    const { before: b, after: a } = change;
    if (a) return b.name !== a.name ? `Renomeou o cliente “${b.name}” para “${a.name}”` : `Editou o cliente “${a.name}”`;
    const moved = of("appointment").filter((c) => c.before && c.after).length;
    return moved ? `Juntou o cliente “${b.name}” a outro (${moved} ${moved === 1 ? "atendimento" : "atendimentos"})` : `Apagou o cliente “${b.name}”`;
  },
  // Atendimentos (individual): what was done, the total, how it was paid.
  (of) => {
    const change = of("appointment")[0];
    if (!change) return null;
    const row = change.after ?? change.before;
    if (!row) return null;
    const items = of("appointmentItem");
    const names = (side: "before" | "after") =>
      items
        .map((i) => i[side])
        .filter((i): i is Row<"appointmentItem"> => Boolean(i))
        .sort((x, y) => x.position - y.position)
        .map((i) => i.name);
    const day = new Date(row.date).toISOString(); // a civil date (UTC midnight), Date or JSON string
    const when = `${day.slice(8, 10)}/${day.slice(5, 7)} ${row.time}`;
    if (!change.before) return `Lançou atendimento: ${names("after").join(" + ")} · ${row.totalCents > 0 ? `${formatBRL(row.totalCents)} · ${paymentText(row)}` : "cortesia"}`;
    if (!change.after) return `Excluiu o atendimento de ${when}: ${names("before").join(" + ")} · ${formatBRL(row.totalCents)}`;
    const { before: b, after: a } = change;
    const parts: string[] = [];
    if (b.totalCents !== a.totalCents) parts.push(`total de ${formatBRL(b.totalCents)} para ${formatBRL(a.totalCents)}`);
    if (paymentText(b) !== paymentText(a)) parts.push(`pagamento de ${paymentText(b)} para ${paymentText(a)}`);
    if (dayMonth(b.date) !== dayMonth(a.date)) parts.push(`dia para ${dayMonth(a.date)}`);
    return `Editou o atendimento de ${when}${parts.length ? `: ${parts.join(", ")}` : ""}`;
  },
  // Livro da Pimenta (individual): a debt written straight in the book, or a payment received.
  (of) => {
    const change = of("tabEntry")[0];
    if (!change) return null;
    const row = change.after ?? change.before;
    if (!row) return null;
    const what = row.note ? ` (${row.note})` : "";
    if (!change.before) return `Anotou fiado no Livro da Pimenta: ${formatBRL(row.amountCents)}${what}`;
    if (!change.after) return `Apagou um fiado do Livro da Pimenta: ${formatBRL(row.amountCents)}${what}`;
    const { before: b, after: a } = change;
    return b.amountCents !== a.amountCents ? `Mudou um fiado do Livro da Pimenta de ${formatBRL(b.amountCents)} para ${formatBRL(a.amountCents)}` : `Editou um fiado do Livro da Pimenta${what}`;
  },
  (of) => {
    const change = of("tabPayment")[0];
    if (!change) return null;
    const row = change.after ?? change.before;
    if (!row) return null;
    const text = `${formatBRL(row.amountCents)} (${PAYMENT_LABELS[row.method]})`;
    if (!change.before) return `Recebeu do Livro da Pimenta: ${text}`;
    if (!change.after) return `Apagou um recebimento do Livro da Pimenta de ${dayMonth(row.date)}: ${text}`;
    return `Editou um recebimento do Livro da Pimenta: ${text}`;
  },
  // Contas da barbearia (shared): the shop's "mural". A fixed bill's payment first (it is an expense too).
  (of) => {
    const change = of("shopExpense")[0];
    if (!change) return null;
    const row = change.after ?? change.before;
    if (!row) return null;
    const parts = of("expenseShare").filter((c) => c.after).length;
    const split = parts > 1 ? `, dividido entre ${parts}` : "";
    const what = row.fixedBillId && row.billMonth ? `${row.description} de ${row.billMonth.slice(5, 7)}/${row.billMonth.slice(0, 4)}` : row.description;
    if (!change.before) return row.fixedBillId ? `Pagou ${what}: ${formatBRL(row.amountCents)}${split}` : `Lançou ${what} (${EXPENSE_CATEGORY_LABELS[row.category]}): ${formatBRL(row.amountCents)}${split}`;
    if (!change.after) return `Apagou a despesa ${what} de ${dayMonth(row.date)}: ${formatBRL(row.amountCents)}`;
    const { before: b, after: a } = change;
    const changes: string[] = [];
    if (b.amountCents !== a.amountCents) changes.push(`valor de ${formatBRL(b.amountCents)} para ${formatBRL(a.amountCents)}`);
    if (b.description !== a.description) changes.push(`descrição para “${a.description}”`);
    if (dayMonth(b.date) !== dayMonth(a.date)) changes.push(`data para ${dayMonth(a.date)}`);
    if (b.category !== a.category) changes.push(`categoria para ${EXPENSE_CATEGORY_LABELS[a.category]}`);
    return `Editou a despesa ${a.description}${changes.length ? `: ${changes.join(", ")}` : ""}`;
  },
  (of) => {
    const change = of("settlement")[0];
    if (!change) return null;
    const row = change.after ?? change.before;
    if (!row) return null;
    const text = `${row.fromName} pagou ${formatBRL(row.amountCents)} a ${row.toName} (${PAYMENT_LABELS[row.paymentMethod]})`;
    if (!change.before) return `Registrou um acerto: ${text}`;
    if (!change.after) return `Apagou o acerto de ${dayMonth(row.date)}: ${text}`;
    return `Editou o acerto: ${text}`;
  },
  (of) => {
    const change = of("fixedBillSkip")[0];
    if (!change) return null;
    const row = change.after ?? change.before;
    if (!row) return null;
    const month = `${row.month.slice(5, 7)}/${row.month.slice(0, 4)}`;
    const what = `“${row.billName}”`;
    return change.after ? `Marcou que não houve ${what} em ${month}` : `Voltou ${what} de ${month} para “a pagar”`;
  },
  (of) => {
    const change = of("fixedBill")[0];
    if (!change) return null;
    const { before: b, after: a } = change;
    if (!b && a) return `Cadastrou a conta fixa “${a.name}”: ${formatBRL(a.amountCents)} todo dia ${a.dueDay}`;
    if (!a && b) return `Apagou a conta fixa “${b.name}”`;
    if (!a || !b) return null;
    const parts: string[] = [];
    if (b.amountCents !== a.amountCents) parts.push(`valor de ${formatBRL(b.amountCents)} para ${formatBRL(a.amountCents)} (daqui pra frente)`);
    if (b.name !== a.name) parts.push(`nome para “${a.name}”`);
    if (b.dueDay !== a.dueDay) parts.push(`vencimento para dia ${a.dueDay}`);
    if (b.active !== a.active) return a.active ? `Reativou a conta fixa “${a.name}”` : `Encerrou a conta fixa “${a.name}”`;
    if (b.endMonth !== a.endMonth)
      return a.endMonth ? `Encerrou a conta fixa “${a.name}” depois de ${a.endMonth.slice(5, 7)}/${a.endMonth.slice(0, 4)}` : `Reativou a conta fixa “${a.name}”`;
    return `Editou a conta fixa “${a.name}”${parts.length ? `: ${parts.join(", ")}` : ""}`;
  },
  // Serviços (shop): every partner reads these in the shop's history.
  (of) => {
    const changes = of("service");
    if (changes.length === 0) return null;
    const created = changes.filter((c) => !c.before);
    if (created.length > 1) return `Cadastrou ${created.length} serviços`;
    if (changes.length > 1) return created.length ? "Atualizou a lista de serviços" : "Reordenou os serviços";
    const [only] = changes;
    if (!only) return null;
    const { before: b, after: a } = only;
    if (!b && a) return `Cadastrou o serviço “${a.name}” (${formatBRL(a.priceCents)})`;
    if (!a && b) return `Apagou o serviço “${b.name}”`;
    if (!a || !b) return null;
    const parts: string[] = [];
    if (b.name !== a.name) parts.push(`renomeou “${b.name}” para “${a.name}”`);
    if (b.priceCents !== a.priceCents) parts.push(`mudou o preço do “${a.name}” de ${formatBRL(b.priceCents)} para ${formatBRL(a.priceCents)}`);
    if (b.active !== a.active) parts.push(a.active ? `reativou o serviço “${a.name}”` : `desativou o serviço “${a.name}”`);
    if (!parts.length && b.icon !== a.icon) parts.push(`trocou o ícone do “${a.name}”`);
    if (!parts.length && b.position !== a.position) parts.push("reordenou os serviços");
    const text = parts.join(" e ") || `editou o serviço “${a.name}”`;
    return text.charAt(0).toUpperCase() + text.slice(1);
  },
];

/**
 * "Histórico": each action on the shop's data, in words, with "Desfazer".
 * Undoing puts every row the action touched back as it was before (rows it
 * created are removed, rows it deleted come back), in one transaction. It is
 * refused when a later action of the same stream, still in effect, touched
 * any of the same rows: that one must be undone first.
 *
 * Who sees and undoes what:
 * - INDIVIDUAL actions: only their owner (another partner gets 404);
 * - SHOP actions: every active partner sees them; only the author undoes.
 */
class HistoryService {
  // ───────────── Recording ─────────────

  /** Saves the changes of one request as an action; returns its id (or null when nothing changed). */
  async save(scope: HistoryScope | null, { userId, authorName, shopId }: { userId: string; authorName: string; shopId: string | null }, changes: Change[]): Promise<string | null> {
    if (changes.length === 0) return null;
    if (!scope || !shopId) throw new Error("History action without scope or shop.");
    // Every row must belong to the requester's shop (and, if individual, to the requester).
    for (const { model, before, after } of changes) {
      for (const row of [before, after]) {
        if (!row) continue;
        if (shopOfRow(model, row) !== shopId) throw new Error(`History row of another shop (${model}).`);
        if (scope === "INDIVIDUAL" && row.userId !== userId) throw new Error(`History row of another user (${model}).`);
      }
    }
    const summary = this.describe(changes);
    const json = JSON.parse(JSON.stringify(changes)) as Prisma.InputJsonValue;
    const sharedBills = scope === "SHOP" && changes.some((c) => SHARED_BILL_MODELS.has(c.model));
    const row = await HistoryDao.create({ scope, userId, shopId, authorName, summary, changes: json, sharedBills });
    return row.id;
  }

  /** One sentence for an action, from the rows it touched. */
  describe(changes: Change[]): string {
    // Recorded rows are the rows Prisma returned for that model.
    const of: ChangesOf = (model) => changes.filter((c) => c.model === model) as unknown as ChangeOf<typeof model>[];
    for (const describer of DESCRIBERS) {
      const text = describer(of);
      if (text) return text;
    }
    return "Alteração nos dados";
  }

  // ───────────── Reading ─────────────

  async list(scope: Scope, which: "me" | "shop" | "bills") {
    const rows = which === "me" ? await HistoryDao.listMine(scope, LIST_LIMIT) : await HistoryDao.listShop(scope, LIST_LIMIT, which === "bills");
    return rows.map((r) => ({
      id: r.id,
      scope: r.scope,
      summary: r.summary,
      createdAt: r.createdAt.toISOString(),
      undoneAt: r.undoneAt?.toISOString() ?? null,
      author: { name: r.authorName, isMe: r.userId === scope.userId },
      canUndo: !r.undoneAt && r.userId === scope.userId,
      changes: storedChanges(r).length,
      sharedBills: r.sharedBills,
    }));
  }

  // ───────────── Undoing ─────────────

  /** Undoes one action. */
  async undo(scope: Scope, id: string) {
    return this.undoActions(scope, id, false);
  }

  /** Undoes this action and every later one of the author's, in the same stream, still in effect (newest first). */
  async undoFrom(scope: Scope, id: string) {
    return this.undoActions(scope, id, true);
  }

  async undoActions(scope: Scope, id: string, fromHere: boolean): Promise<{ undone: { id: string; summary: string }[] }> {
    return withTransaction(async (tx) => {
      const action = await HistoryDao.findVisible(scope, id, { tx });
      if (!action) throw new NotFoundError("Ação não encontrada no histórico.");
      if (action.userId !== scope.userId) throw new ForbiddenError("Só quem fez esta alteração pode desfazê-la.");
      if (action.undoneAt) throw new ConflictError("Esta ação já foi desfeita.");
      const targets = fromHere ? await HistoryDao.listActiveFromByAuthor(action, { tx }) : [action];
      const ids = new Set(targets.map((t) => t.id));

      // A later action (not being undone now) that touched the same rows blocks it — even another partner's.
      const keys = new Set(targets.flatMap((t) => storedChanges(t).map((c) => `${c.model}:${c.id}`)));
      const later = (await HistoryDao.listActiveAfter(action, { tx })).filter((a) => !ids.has(a.id));
      const blocker = later.reverse().find((a) => storedChanges(a).some((c) => keys.has(`${c.model}:${c.id}`)));
      if (blocker) {
        const mine = blocker.userId === scope.userId;
        throw new ConflictError(
          mine
            ? `Não dá para desfazer sozinho: “${blocker.summary}” (${brDate(blocker.createdAt)}) mexeu nos mesmos dados depois. Desfaça essa primeiro, ou use “Desfazer tudo a partir daqui”.`
            : `Não dá para desfazer: ${blocker.authorName || "outro sócio"} mexeu nos mesmos dados depois (“${blocker.summary}”, ${brDate(blocker.createdAt)}).`,
          { blockedBy: blocker.id },
        );
      }

      // An expense that already went into a settlement between the partners stays as it is
      // (the settlement was computed with it): the fix is a new expense or settlement.
      const settlementsUndoneToo = targets.flatMap((t) => storedChanges(t).filter((c) => c.model === "settlement" && c.before === null).map((c) => c.id));
      for (const target of targets) {
        const touchesExpense = storedChanges(target).some((c) => c.model === "shopExpense" && !(c.before === null && c.after === null));
        if (touchesExpense && (await SettlementDao.existsAfter({ shopId: target.shopId }, target.createdAt, settlementsUndoneToo, { tx }))) {
          throw new ConflictError("Não dá para desfazer: essa despesa já entrou num acerto entre os sócios. Para corrigir, lance uma nova despesa ou um acerto.");
        }
      }

      try {
        for (const target of targets) {
          for (const change of [...storedChanges(target)].reverse()) await this.revert(tx, change);
        }
      } catch (error) {
        const code = prismaErrorCode(error);
        if (code === "P2003" || code === "P2002" || code === "P2025") {
          throw new ConflictError("Não dá para desfazer: outros dados já dependem disso agora.");
        }
        throw error;
      }
      const { count } = await HistoryDao.markUndone([...ids], { tx });
      if (count !== ids.size) throw new ConflictError("Esta ação acabou de ser desfeita em outro aparelho.");
      return { undone: targets.map((t) => ({ id: t.id, summary: t.summary })) };
    });
  }

  /** Puts one row back as it was before the action. */
  async revert(tx: Tx, { model, id, before, after }: Change): Promise<void> {
    // One code path for every tracked table: the rows are this table's own columns, as recorded.
    const delegate = tx[model] as unknown as {
      deleteMany(args: object): Promise<unknown>;
      create(args: object): Promise<unknown>;
      update(args: object): Promise<unknown>;
    };
    if (before === null) {
      await delegate.deleteMany({ where: { id } }); // it was created by the action
      return;
    }
    if (after === null) {
      await delegate.create({ data: before }); // it was deleted by the action
      return;
    }
    const data = Object.fromEntries(Object.entries(before).filter(([k]) => !KEEP_ON_UPDATE.has(k)));
    await delegate.update({ where: { id }, data });
  }
}

export default new HistoryService();
