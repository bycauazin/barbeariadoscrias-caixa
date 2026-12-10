import AppointmentDao from "../daos/AppointmentDao.ts";
import ExpenseShareDao from "../daos/ExpenseShareDao.ts";
import TabPaymentDao from "../daos/TabPaymentDao.ts";
import { CLIENT_GONE_DAYS, PAYMENT_METHODS, REPORT_MAX_DAYS } from "../shared/constants.ts";
import { ValidationError } from "../shared/errors.ts";
import type { MemberScope } from "../shared/scope.ts";
import { localDateTime } from "../utils/appointmentUtils.ts";
import { addDays, dbToCivilDate } from "../utils/dateUtils.ts";
import {
  byDay,
  byPayment,
  byService,
  changePercent,
  goneClients,
  periodDays,
  presetPeriod,
  previousPeriod,
  tabMoves,
  topClients,
  totalsOf,
  weekdayHourGrid,
  type Period,
  type ReportAppointment,
} from "../utils/reportUtils.ts";
import ClientService from "./ClientService.ts";
import ServiceService from "./ServiceService.ts";

export type ReportQuery = { preset?: "today" | "7d" | "month" | undefined; from?: string | undefined; to?: string | undefined };

const fieldError = (field: string, message: string) => new ValidationError("Verifique os campos destacados.", { [field]: message });

/**
 * "Relatórios" (individual): only the barber's own appointments and their own
 * part of the shop's expenses. Never a total of the shop, never a comparison
 * with another partner. Every number is computed here (utils/reportUtils).
 */
class ReportService {
  period(scope: MemberScope, query: ReportQuery): Period & { preset: ReportQuery["preset"] | "custom" } {
    const today = localDateTime(scope.timezone).date;
    if (query.from || query.to) {
      if (!query.from || !query.to) throw fieldError(query.from ? "to" : "from", "Informe as duas datas.");
      if (query.from > query.to) throw fieldError("to", "A data final vem depois da inicial.");
      if (query.to > today) throw fieldError("to", "A data final não pode ser no futuro.");
      if (periodDays({ from: query.from, to: query.to }) > REPORT_MAX_DAYS) throw fieldError("from", `No máximo ${REPORT_MAX_DAYS} dias.`);
      return { from: query.from, to: query.to, preset: "custom" };
    }
    const preset = query.preset ?? "month";
    return { ...presetPeriod(preset, today), preset };
  }

  async appointments(scope: MemberScope, period: Period): Promise<ReportAppointment[]> {
    const rows = await AppointmentDao.listBetween(scope, period.from, period.to);
    return rows.map((r) => ({ ...r, date: dbToCivilDate(r.date) }));
  }

  async report(scope: MemberScope, query: ReportQuery) {
    const period = this.period(scope, query);
    const before = previousPeriod(period);
    const today = localDateTime(scope.timezone).date;
    const [now, prev, myShareCents, prevShareCents, clients, services, received] = await Promise.all([
      this.appointments(scope, period),
      this.appointments(scope, before),
      ExpenseShareDao.mySharesBetween(scope, period.from, period.to),
      ExpenseShareDao.mySharesBetween(scope, before.from, before.to),
      ClientService.list(scope),
      ServiceService.list(scope),
      TabPaymentDao.listBetween(scope, period.from, period.to),
    ]);
    const totals = totalsOf(now);
    const prevTotals = totalsOf(prev);
    const profitCents = totals.revenueCents - myShareCents;
    const prevProfitCents = prevTotals.revenueCents - prevShareCents;
    const clientsById = new Map(clients.map((c) => [c.id, c]));
    const icons = new Map(services.map((s) => [s.name, s.icon])); // names are unique in a shop; a renamed one falls back to scissors

    return {
      period: { from: period.from, to: period.to, preset: period.preset, days: periodDays(period) },
      previous: { from: before.from, to: before.to, ...prevTotals, profitCents: prevProfitCents },
      totals,
      profit: { revenueCents: totals.revenueCents, mySharedExpensesCents: myShareCents, profitCents },
      change: {
        revenue: changePercent(totals.revenueCents, prevTotals.revenueCents),
        count: changePercent(totals.count, prevTotals.count),
        averageTicket: totals.averageTicketCents !== null && prevTotals.averageTicketCents !== null ? changePercent(totals.averageTicketCents, prevTotals.averageTicketCents) : null,
        profit: prevProfitCents > 0 ? changePercent(profitCents, prevProfitCents) : null,
      },
      byService: byService(now).map((row) => ({ ...row, icon: icons.get(row.name) ?? null })),
      byPayment: byPayment(now, PAYMENT_METHODS, received),
      fiado: tabMoves(now, received),
      byDay: byDay(now, period),
      weekdayHour: weekdayHourGrid(now),
      topClients: topClients(now, clientsById),
      goneClients: goneClients(clients, today, CLIENT_GONE_DAYS).slice(0, 20),
    };
  }

  /** Quick totals for the bot: today, this week (Monday on), this month so far. */
  async quick(scope: MemberScope, which: "today" | "week" | "month") {
    const today = localDateTime(scope.timezone).date;
    const weekday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
    const from = which === "today" ? today : which === "week" ? addDays(today, -weekday) : `${today.slice(0, 7)}-01`;
    const [rows, received] = await Promise.all([this.appointments(scope, { from, to: today }), TabPaymentDao.listBetween(scope, from, today)]);
    return { from, to: today, ...totalsOf(rows), byPayment: byPayment(rows, PAYMENT_METHODS, received), fiado: tabMoves(rows, received) };
  }
}

export default new ReportService();
