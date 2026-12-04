import HistoryDao from "../daos/HistoryDao.js";
import { withTransaction } from "../database/transaction.js";
import { PAYMENT_LABELS } from "../shared/constants.js";
import { ConflictError, ForbiddenError, NotFoundError } from "../shared/errors.js";
import { formatBRL } from "../utils/moneyUtils.js";

const LIST_LIMIT = 60;
const brDate = (date) =>
  new Date(date).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", "");

/** Fields that are not restored on an update (they describe the row itself). */
const KEEP_ON_UPDATE = new Set(["id", "createdAt", "updatedAt"]);

/** Shop of a recorded row: the `shop` row is the shop itself. */
const shopOfRow = (model, row) => (model === "shop" ? row.id : row.shopId);

/**
 * One sentence per model, from the rows an action touched. Each stage adds
 * the describers of its tables; the first that answers wins.
 * @type {Array<(of: (model: string) => any[]) => string | null>}
 */
const DESCRIBERS = [
  (of) => {
    const change = of("shop")[0];
    if (!change?.before || !change.after) return null;
    const { before: b, after: a } = change;
    const parts = [];
    if (b.name !== a.name) parts.push(`o nome da barbearia de “${b.name}” para “${a.name}”`);
    if (b.city !== a.city) parts.push(`a cidade de “${b.city}” para “${a.city}”`);
    return parts.length ? `Mudou ${parts.join(" e ")}` : "Editou a barbearia";
  },
  // Atendimentos (individual): what was done, the total, how it was paid.
  (of) => {
    const change = of("appointment")[0];
    if (!change) return null;
    const row = change.after ?? change.before;
    const items = of("appointmentItem");
    const names = (side) => items.map((i) => i[side]).filter(Boolean).sort((x, y) => x.position - y.position).map((i) => i.name);
    const day = new Date(row.date).toISOString(); // a civil date (UTC midnight), Date or JSON string
    const when = `${day.slice(8, 10)}/${day.slice(5, 7)} ${row.time}`;
    if (!change.before) return `Lançou atendimento: ${names("after").join(" + ")} · ${formatBRL(row.totalCents)} · ${PAYMENT_LABELS[row.paymentMethod]}`;
    if (!change.after) return `Excluiu o atendimento de ${when}: ${names("before").join(" + ")} · ${formatBRL(row.totalCents)}`;
    const { before: b, after: a } = change;
    const parts = [];
    if (b.totalCents !== a.totalCents) parts.push(`total de ${formatBRL(b.totalCents)} para ${formatBRL(a.totalCents)}`);
    if (b.paymentMethod !== a.paymentMethod) parts.push(`pagamento de ${PAYMENT_LABELS[b.paymentMethod]} para ${PAYMENT_LABELS[a.paymentMethod]}`);
    return `Editou o atendimento de ${when}${parts.length ? `: ${parts.join(", ")}` : ""}`;
  },
  // Serviços (shop): every partner reads these in the shop's history.
  (of) => {
    const changes = of("service");
    if (changes.length === 0) return null;
    const created = changes.filter((c) => !c.before);
    if (created.length > 1) return `Cadastrou ${created.length} serviços`;
    if (changes.length > 1) return created.length ? "Atualizou a lista de serviços" : "Reordenou os serviços";
    const { before: b, after: a } = changes[0];
    if (!b) return `Cadastrou o serviço “${a.name}” (${formatBRL(a.priceCents)})`;
    if (!a) return `Apagou o serviço “${b.name}”`;
    const parts = [];
    if (b.name !== a.name) parts.push(`renomeou “${b.name}” para “${a.name}”`);
    if (b.priceCents !== a.priceCents) parts.push(`mudou o preço do “${a.name}” de ${formatBRL(b.priceCents)} para ${formatBRL(a.priceCents)}`);
    if (b.active !== a.active) parts.push(a.active ? `reativou o serviço “${a.name}”` : `desativou o serviço “${a.name}”`);
    if (!parts.length && b.icon !== a.icon) parts.push(`trocou o ícone do “${a.name}”`);
    if (!parts.length && b.position !== a.position) parts.push("reordenou os serviços");
    const text = parts.join(" e ") || `editou o serviço “${a.name}”`;
    return text[0].toUpperCase() + text.slice(1);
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

  /**
   * Saves the changes of one request as an action; returns its id (or null when nothing changed).
   * @param {"INDIVIDUAL" | "SHOP"} scope
   * @param {{ userId: string, authorName: string, shopId: string | null }} author
   */
  async save(scope, { userId, authorName, shopId }, changes) {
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
    const row = await HistoryDao.create({ scope, userId, shopId, authorName, summary, changes: JSON.parse(JSON.stringify(changes)) });
    return row.id;
  }

  /** One sentence for an action, from the rows it touched. */
  describe(changes) {
    const of = (model) => changes.filter((c) => c.model === model);
    for (const describer of DESCRIBERS) {
      const text = describer(of);
      if (text) return text;
    }
    return "Alteração nos dados";
  }

  // ───────────── Reading ─────────────

  /** @param {{ shopId: string, userId: string }} scope @param {"me" | "shop"} which */
  async list(scope, which) {
    const rows = which === "shop" ? await HistoryDao.listShop(scope, LIST_LIMIT) : await HistoryDao.listMine(scope, LIST_LIMIT);
    return rows.map((r) => ({
      id: r.id,
      scope: r.scope,
      summary: r.summary,
      createdAt: r.createdAt.toISOString(),
      undoneAt: r.undoneAt?.toISOString() ?? null,
      author: { name: r.authorName, isMe: r.userId === scope.userId },
      canUndo: !r.undoneAt && r.userId === scope.userId,
      changes: r.changes.length,
    }));
  }

  // ───────────── Undoing ─────────────

  /** Undoes one action. */
  async undo(scope, id) {
    return this.undoActions(scope, id, false);
  }

  /** Undoes this action and every later one of the author's, in the same stream, still in effect (newest first). */
  async undoFrom(scope, id) {
    return this.undoActions(scope, id, true);
  }

  async undoActions(scope, id, fromHere) {
    return withTransaction(async (tx) => {
      const action = await HistoryDao.findVisible(scope, id, { tx });
      if (!action) throw new NotFoundError("Ação não encontrada no histórico.");
      if (action.userId !== scope.userId) throw new ForbiddenError("Só quem fez esta alteração pode desfazê-la.");
      if (action.undoneAt) throw new ConflictError("Esta ação já foi desfeita.");
      const targets = fromHere ? await HistoryDao.listActiveFromByAuthor(action, { tx }) : [action];
      const ids = new Set(targets.map((t) => t.id));

      // A later action (not being undone now) that touched the same rows blocks it — even another partner's.
      const keys = new Set(targets.flatMap((t) => t.changes.map((c) => `${c.model}:${c.id}`)));
      const later = (await HistoryDao.listActiveAfter(action, { tx })).filter((a) => !ids.has(a.id));
      const blocker = later.reverse().find((a) => a.changes.some((c) => keys.has(`${c.model}:${c.id}`)));
      if (blocker) {
        const mine = blocker.userId === scope.userId;
        throw new ConflictError(
          mine
            ? `Não dá para desfazer sozinho: “${blocker.summary}” (${brDate(blocker.createdAt)}) mexeu nos mesmos dados depois. Desfaça essa primeiro, ou use “Desfazer tudo a partir daqui”.`
            : `Não dá para desfazer: ${blocker.authorName || "outro sócio"} mexeu nos mesmos dados depois (“${blocker.summary}”, ${brDate(blocker.createdAt)}).`,
          { blockedBy: blocker.id },
        );
      }

      try {
        for (const target of targets) {
          for (const change of [...target.changes].reverse()) await this.revert(tx, change);
        }
      } catch (error) {
        if (error?.code === "P2003" || error?.code === "P2002" || error?.code === "P2025") {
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
  async revert(tx, { model, id, before, after }) {
    const delegate = tx[model];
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
