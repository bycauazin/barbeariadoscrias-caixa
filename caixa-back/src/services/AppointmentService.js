import AppointmentDao from "../daos/AppointmentDao.js";
import AppointmentItemDao from "../daos/AppointmentItemDao.js";
import ClientDao from "../daos/ClientDao.js";
import ServiceDao from "../daos/ServiceDao.js";
import { withTransaction } from "../database/transaction.js";
import { APPOINTMENT_MAX_DAYS_BACK, PAYMENT_METHODS, TOP_SERVICES_DAYS } from "../shared/constants.js";
import { NotFoundError, ValidationError, isUniqueViolation } from "../shared/errors.js";
import { withoutHistory } from "../shared/history.js";
import { appointmentTotal, dayClosing, localDateTime } from "../utils/appointmentUtils.js";
import { addDays, civilDateToDb, dbToCivilDate } from "../utils/dateUtils.js";

const notFound = () => new NotFoundError("Atendimento não encontrado.");

const toDto = (a) => ({
  id: a.id,
  date: dbToCivilDate(a.date),
  time: a.time,
  paymentMethod: a.paymentMethod,
  client: a.client ? { id: a.client.id, name: a.client.name } : null,
  note: a.note,
  totalCents: a.totalCents,
  items: a.items.map((i) => ({ id: i.id, serviceId: i.serviceId, name: i.name, priceCents: i.priceCents })),
});

/**
 * Atendimentos (individual): only the barber who did them sees, edits or
 * undoes them. Every query goes through the request's scope (shop AND user,
 * from the session): another partner's appointment is simply not found (404).
 *
 * An appointment has one or more services from the shop's list, each with
 * the price charged (the list price unless typed otherwise), the payment
 * method, and optionally the client's name and a note. Total = sum of the
 * items, computed here. Editing and deleting go through the Histórico.
 */
class AppointmentService {
  today(scope) {
    return localDateTime(scope.timezone).date;
  }

  /** The day's list and its closing by payment method (the "Hoje" screen). */
  async listDay(scope, date = this.today(scope)) {
    const rows = await AppointmentDao.listDay(scope, date);
    const appointments = rows.map(toDto);
    return { date, today: this.today(scope), appointments, closing: dayClosing(appointments, PAYMENT_METHODS) };
  }

  async get(scope, id) {
    const row = await AppointmentDao.findWithDetails(scope, id);
    if (!row) throw notFound();
    return toDto(row);
  }

  async create(scope, input) {
    return withTransaction(async (tx) => {
      const { data, items } = await this.build(scope, input, null, tx);
      const appointment = await AppointmentDao.create(scope, data, { tx });
      await AppointmentItemDao.createMany(scope, items.map((i) => ({ ...i, appointmentId: appointment.id })), { tx });
      return toDto(await AppointmentDao.findWithDetails(scope, appointment.id, { tx }));
    });
  }

  /** Replaces the appointment's details and services (one action in the Histórico). */
  async update(scope, id, input) {
    return withTransaction(async (tx) => {
      const current = await AppointmentDao.find(scope, id, { tx });
      if (!current) throw notFound();
      const { data, items } = await this.build(scope, input, current, tx);
      await AppointmentItemDao.deleteMany(scope, { appointmentId: id }, { tx });
      await AppointmentDao.update(scope, id, data, { tx });
      await AppointmentItemDao.createMany(scope, items.map((i) => ({ ...i, appointmentId: id })), { tx });
      return toDto(await AppointmentDao.findWithDetails(scope, id, { tx }));
    });
  }

  /** Items first, so the Histórico keeps them and "Desfazer" brings the whole appointment back. */
  async remove(scope, id) {
    await withTransaction(async (tx) => {
      if (!(await AppointmentDao.find(scope, id, { tx }))) throw notFound();
      await AppointmentItemDao.deleteMany(scope, { appointmentId: id }, { tx });
      await AppointmentDao.delete(scope, id, { tx });
    });
  }

  /** How many times the barber used each service lately ("mais usados primeiro"). Their own numbers only. */
  async topServices(scope) {
    const rows = await AppointmentItemDao.usesSince(scope, addDays(this.today(scope), -TOP_SERVICES_DAYS));
    return rows.map((r) => ({ serviceId: r.serviceId, count: r._count._all })).sort((a, b) => b.count - a.count);
  }

  // ───── helpers ─────

  /**
   * Turns the request into rows. Date and time default to now in the shop's
   * time zone (or, when editing, to the appointment's own). The services must
   * be the shop's; each item keeps the name and the price charged.
   */
  async build(scope, input, current, tx) {
    const now = localDateTime(scope.timezone);
    const date = input.date ?? (current ? dbToCivilDate(current.date) : now.date);
    const time = input.time ?? (current ? current.time : now.time);
    if (date > now.date) throw new ValidationError("Verifique os campos destacados.", { date: "A data não pode ser no futuro." });
    if (date < addDays(now.date, -APPOINTMENT_MAX_DAYS_BACK)) throw new ValidationError("Verifique os campos destacados.", { date: "Data muito antiga." });

    const ids = [...new Set(input.items.map((i) => i.serviceId))];
    const services = new Map((await ServiceDao.findMany(scope, ids, { tx })).map((s) => [s.id, s]));
    if (services.size !== ids.length) throw new ValidationError("Verifique os campos destacados.", { items: "Serviço não encontrado. Recarregue a lista." });
    const items = input.items.map((item, position) => {
      const service = services.get(item.serviceId);
      return { serviceId: service.id, name: service.name, priceCents: item.priceCents ?? service.priceCents, position };
    });

    let clientId = current?.clientId ?? null;
    if (input.clientName !== undefined) clientId = input.clientName ? await this.clientIdFor(scope, input.clientName, tx) : null;
    const note = input.note !== undefined ? input.note : (current?.note ?? null);

    return {
      data: { date: civilDateToDb(date), time, paymentMethod: input.paymentMethod, clientId, note, totalCents: appointmentTotal(items) },
      items,
    };
  }

  /**
   * The barber's client with this name, created when new. Creating a client is
   * not an action of its own in the Histórico: undoing the appointment keeps
   * the name for the suggestions (it has no numbers by itself).
   */
  async clientIdFor(scope, name, tx) {
    const existing = await ClientDao.findByName(scope, name, { tx });
    if (existing) return existing.id;
    try {
      return (await withoutHistory(() => ClientDao.create(scope, { name }, { tx }))).id;
    } catch (error) {
      if (isUniqueViolation(error)) return (await ClientDao.findByName(scope, name, { tx })).id;
      throw error;
    }
  }
}

export default new AppointmentService();
