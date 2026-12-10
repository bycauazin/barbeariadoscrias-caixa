import AppointmentDao from "../daos/AppointmentDao.ts";
import ClientDao from "../daos/ClientDao.ts";
import TabEntryDao from "../daos/TabEntryDao.ts";
import TabPaymentDao from "../daos/TabPaymentDao.ts";
import { withTransaction } from "../database/transaction.ts";
import type { Tx } from "../database/types.ts";
import { withoutHistory } from "../shared/history.ts";
import { CLIENT_GONE_DAYS } from "../shared/constants.ts";
import { NotFoundError, ValidationError } from "../shared/errors.ts";
import type { MemberScope, Scope } from "../shared/scope.ts";
import { localDateTime } from "../utils/appointmentUtils.ts";
import { addDays, dbToCivilDate } from "../utils/dateUtils.ts";
import { periodDays } from "../utils/reportUtils.ts";

/** What the client form sends, already checked (phone in digits with the country code; left out stays as it is). */
type ClientInput = { name: string; note: string; phone?: string | null | undefined };

/**
 * "Clientes" (individual): a barber's own registered clients, with
 * visits, total spent, last visit and the number assigned at registration.
 */
class ClientService {
  async list(scope: MemberScope) {
    const today = localDateTime(scope.timezone).date;
    const goneBefore = addDays(today, -CLIENT_GONE_DAYS);
    const [clients, stats] = await Promise.all([ClientDao.list(scope), AppointmentDao.statsByClient(scope)]);
    const byClient = new Map(stats.map((s) => [s.clientId, s]));
    return clients
      .map((c) => {
        const s = byClient.get(c.id);
        const lastVisit = s?._max.date ? dbToCivilDate(s._max.date) : null;
        return {
          id: c.id,
          name: c.name,
          number: c.number,
          note: c.note,
          phone: c.phone,
          visits: s?._count._all ?? 0,
          totalCents: s?._sum.totalCents ?? 0,
          lastVisit,
          daysAway: lastVisit ? periodDays({ from: lastVisit, to: today }) - 1 : null,
          gone: lastVisit !== null && lastVisit < goneBefore,
        };
      })
      .sort((a, b) => (b.lastVisit ?? "").localeCompare(a.lastVisit ?? "") || a.name.localeCompare(b.name, "pt-BR"));
  }

  async create(scope: MemberScope, input: ClientInput) {
    return withTransaction(async (tx) => {
      await ClientDao.lockName(scope, input.name, tx);
      await this.assertTellsApart(scope, null, input, tx);
      const { id, number, note, phone } = await ClientDao.create(scope, { name: input.name, note: input.note, phone: input.phone ?? null }, { tx });
      return { id, name: input.name, number, note, phone };
    });
  }

  /** "Editar cliente": name, "Como lembrar" and WhatsApp (phone left out stays as it is). */
  async update(scope: MemberScope, id: string, input: ClientInput) {
    return withTransaction(async (tx) => {
      const client = await ClientDao.find(scope, id, { tx });
      if (!client) throw notFound();
      const next = { name: input.name, note: input.note, phone: input.phone === undefined ? client.phone : input.phone };
      await ClientDao.lockName(scope, next.name, tx);
      await this.assertTellsApart(scope, id, next, tx);
      const row = await ClientDao.update(scope, id, next, { tx });
      return { id: row.id, name: row.name, number: row.number, note: row.note, phone: row.phone };
    });
  }

  /**
   * Each client must be someone the barber can tell apart: two "Luan" need
   * different "Como lembrar" ("da rua 10", "o gordo"), and a WhatsApp number
   * belongs to one client only. Clients registered before "Como lembrar"
   * existed may have none (`ClientService.idFor`, old app versions).
   */
  async assertTellsApart(scope: Scope, id: string | null, input: ClientInput, tx: Tx): Promise<void> {
    const others = (await ClientDao.namesakes(scope, input.name, { tx })).filter((c) => c.id !== id);
    if (others.some((c) => c.note && fold(c.note) === fold(input.note))) {
      throw fieldError("note", `Você já tem ${others.map(describe).join(", ")}. Escreva outro jeito de lembrar deste.`);
    }
    if (input.phone) {
      const owner = await ClientDao.findByPhone(scope, input.phone, { tx });
      if (owner && owner.id !== id) throw fieldError("phone", `Esse WhatsApp já é de ${describe(owner)}.`);
    }
  }

  /**
   * "Juntar clientes": the same person written two ways. Every visit of `id`
   * goes to `intoId` and `id` is deleted, in one action of the Histórico
   * (Desfazer separates them again). Their Livro da Pimenta goes along.
   */
  async merge(scope: MemberScope, id: string, intoId: string) {
    if (id === intoId) throw new ValidationError("Verifique os campos destacados.", { intoId: "Escolha outro cliente." });
    return withTransaction(async (tx) => {
      const [from, into] = await Promise.all([ClientDao.find(scope, id, { tx }), ClientDao.find(scope, intoId, { tx })]);
      if (!from || !into) throw notFound();
      const { count } = await AppointmentDao.moveClient(scope, id, intoId, { tx });
      await TabEntryDao.moveClient(scope, id, intoId, { tx });
      await TabPaymentDao.moveClient(scope, id, intoId, { tx });
      await ClientDao.delete(scope, id, { tx });
      // The WhatsApp and "Como lembrar" go along when the one kept has none.
      const keep = { note: into.note ?? from.note, phone: into.phone ?? from.phone };
      if (keep.note !== into.note || keep.phone !== into.phone) await ClientDao.update(scope, intoId, keep, { tx });
      return { id: into.id, name: into.name, moved: count };
    });
  }

  /**
   * The barber's client with this name, created when new (appointments and
   * the Livro da Pimenta). Creating a client is not an action of its own in
   * the Histórico: undoing the appointment keeps the name for the suggestions
   * (it has no numbers by itself).
   */
  async idFor(scope: Scope, name: string, tx: Tx): Promise<string> {
    await ClientDao.lockName(scope, name, tx);
    const matches = await ClientDao.findByName(scope, name, { tx });
    if (matches.length > 1) {
      const message = "Há mais de um cliente com esse nome. Escolha pelo código no app.";
      throw new ValidationError(message, { clientName: message });
    }
    return matches[0]?.id ?? (await withoutHistory(() => ClientDao.create(scope, { name }, { tx }))).id;
  }

  async requireId(scope: Scope, id: string, tx: Tx): Promise<string> {
    if (!(await ClientDao.find(scope, id, { tx }))) throw notFound();
    return id;
  }
}

const notFound = () => new NotFoundError("Cliente não encontrado.");
const fieldError = (field: string, message: string) => new ValidationError("Verifique os campos destacados.", { [field]: message });
const fold = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
/** "“Luan” (da rua 10)", "“Luan” #0012": how the barber recognizes a client in a message. */
const describe = (c: { name: string; number: number; note: string | null }) => `“${c.name}” ${c.note ? `(${c.note})` : `#${String(c.number).padStart(4, "0")}`}`;

export default new ClientService();
