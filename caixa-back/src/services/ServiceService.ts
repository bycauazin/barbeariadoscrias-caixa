import type { Service } from "@prisma/client";
import AppointmentItemDao from "../daos/AppointmentItemDao.ts";
import ServiceDao from "../daos/ServiceDao.ts";
import { withTransaction } from "../database/transaction.ts";
import { SERVICES_MAX } from "../shared/constants.ts";
import { ConflictError, NotFoundError, ValidationError, isUniqueViolation } from "../shared/errors.ts";
import type { ServiceCreateInput, ServiceUpdateInput } from "../forms/service/Save.ts";
import type { ShopScope } from "../shared/scope.ts";
import type { ServicePreset } from "../shared/servicePresets.ts";

const toDto = (s: Service) => ({ id: s.id, name: s.name, priceCents: s.priceCents, icon: s.icon, active: s.active, position: s.position });
const duplicateName = () => new ValidationError("Verifique os campos destacados.", { name: "Já existe um serviço com esse nome." });
const notFound = () => new NotFoundError("Serviço não encontrado.");

/**
 * "Serviços": the shop's list (shop level). Any partner adds, edits,
 * reorders or deactivates; each change goes to the shop's history, which
 * every partner sees. A service already used in an appointment is never
 * deleted — it is deactivated, so past appointments keep their name and price
 * (each item also stores the name and the price charged).
 */
class ServiceService {
  async list(scope: ShopScope) {
    return (await ServiceDao.list(scope)).map(toDto);
  }

  async create(scope: ShopScope, { name, priceCents, icon }: ServiceCreateInput) {
    return withTransaction(async (tx) => {
      if ((await ServiceDao.count(scope, {}, { tx })) >= SERVICES_MAX) throw new ConflictError(`A lista já tem ${SERVICES_MAX} serviços, o máximo.`);
      const position = await ServiceDao.nextPosition(scope, { tx });
      try {
        return toDto(await ServiceDao.create(scope, { name, priceCents, icon, position }, { tx }));
      } catch (error) {
        if (isUniqueViolation(error)) throw duplicateName();
        throw error;
      }
    });
  }

  async update(scope: ShopScope, id: string, data: ServiceUpdateInput) {
    if (!(await ServiceDao.find(scope, id))) throw notFound();
    try {
      return toDto(await ServiceDao.update(scope, id, data));
    } catch (error) {
      if (isUniqueViolation(error)) throw duplicateName();
      throw error;
    }
  }

  /** New order of the whole list: `ids` must be exactly the shop's services. */
  async reorder(scope: ShopScope, ids: string[]) {
    return withTransaction(async (tx) => {
      const current = await ServiceDao.list(scope, { tx });
      const known = new Set(current.map((s) => s.id));
      if (ids.length !== known.size || new Set(ids).size !== ids.length || ids.some((id) => !known.has(id))) {
        throw new ValidationError("A lista mudou enquanto você reordenava. Recarregue e tente de novo.", { ids: "Lista desatualizada." });
      }
      for (const [position, id] of ids.entries()) {
        if (current.find((s) => s.id === id)?.position !== position) await ServiceDao.update(scope, id, { position }, { tx });
      }
      return (await ServiceDao.list(scope, { tx })).map(toDto);
    });
  }

  /** Deletes a service never used; a used one is deactivated instead. */
  async remove(scope: ShopScope, id: string) {
    return withTransaction(async (tx) => {
      if (!(await ServiceDao.find(scope, id, { tx }))) throw notFound();
      if (await AppointmentItemDao.serviceWasUsed(scope, id, { tx })) {
        await ServiceDao.update(scope, id, { active: false }, { tx });
        return { deleted: false, deactivated: true };
      }
      await ServiceDao.delete(scope, id, { tx });
      return { deleted: true, deactivated: false };
    });
  }

  /** First access: fills an EMPTY list with a ready-made one (`SUGGESTED_SERVICES`). */
  async loadPreset(scope: ShopScope, preset: readonly ServicePreset[]) {
    return withTransaction(async (tx) => {
      if ((await ServiceDao.count(scope, {}, { tx })) > 0) throw new ConflictError("A barbearia já tem serviços cadastrados.");
      await ServiceDao.createMany(scope, preset.map((s, position) => ({ name: s.name, priceCents: s.priceCents, icon: s.icon, position })), { tx });
      return (await ServiceDao.list(scope, { tx })).map(toDto);
    });
  }

  /**
   * Applies a price table (scripts): a service with the same name (any case)
   * gets the new price and comes back active; a missing one is added at the
   * end. Services not in the table are left as they are.
   */
  async applyPriceList(scope: ShopScope, table: readonly ServicePreset[]): Promise<{ created: string[]; updated: string[]; unchanged: string[] }> {
    return withTransaction(async (tx) => {
      const current = await ServiceDao.list(scope, { tx });
      const byName = new Map(current.map((s) => [s.name.trim().toLowerCase(), s]));
      let position = await ServiceDao.nextPosition(scope, { tx });
      const result: { created: string[]; updated: string[]; unchanged: string[] } = { created: [], updated: [], unchanged: [] };
      for (const entry of table) {
        const existing = byName.get(entry.name.trim().toLowerCase());
        if (!existing) {
          await ServiceDao.create(scope, { name: entry.name, priceCents: entry.priceCents, icon: entry.icon, position: position++ }, { tx });
          result.created.push(entry.name);
        } else if (existing.priceCents !== entry.priceCents || !existing.active) {
          await ServiceDao.update(scope, existing.id, { priceCents: entry.priceCents, active: true }, { tx });
          result.updated.push(entry.name);
        } else {
          result.unchanged.push(entry.name);
        }
      }
      return result;
    });
  }
}

export default new ServiceService();
