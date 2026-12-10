import { describe, expect, it } from "vitest";
import {
  averageCents,
  byDay,
  byPayment,
  byService,
  changePercent,
  goneClients,
  periodDays,
  presetPeriod,
  previousPeriod,
  topClients,
  totalsOf,
  weekdayHourGrid,
  type ReportAppointment,
} from "../../src/utils/reportUtils.ts";

const appt = (date: string, time: string, totalCents: number, paymentMethod = "PIX", clientId: string | null = null, items = [{ serviceId: "s1", name: "Corte", priceCents: totalCents }]): ReportAppointment => ({
  date,
  time,
  totalCents,
  paymentMethod,
  clientId,
  items,
});

describe("periods", () => {
  it("counts days with both ends and finds the period before", () => {
    expect(periodDays({ from: "2026-12-01", to: "2026-12-07" })).toBe(7);
    expect(previousPeriod({ from: "2026-12-01", to: "2026-12-07" })).toEqual({ from: "2026-11-24", to: "2026-11-30" });
    expect(previousPeriod({ from: "2026-03-01", to: "2026-03-01" })).toEqual({ from: "2026-02-28", to: "2026-02-28" });
  });

  it("presets end today", () => {
    expect(presetPeriod("today", "2026-12-04")).toEqual({ from: "2026-12-04", to: "2026-12-04" });
    expect(presetPeriod("7d", "2026-12-04")).toEqual({ from: "2026-11-28", to: "2026-12-04" });
    expect(presetPeriod("month", "2026-12-04")).toEqual({ from: "2026-12-01", to: "2026-12-04" });
  });
});

describe("numbers", () => {
  it("average ticket and change in percent", () => {
    expect(averageCents(10000, 3)).toBe(3333);
    expect(averageCents(0, 0)).toBeNull();
    expect(changePercent(150, 100)).toBe(50);
    expect(changePercent(50, 100)).toBe(-50);
    expect(changePercent(10, 0)).toBeNull();
  });

  it("totals, by service and by payment", () => {
    const rows = [
      appt("2026-12-01", "09:00", 3500, "PIX"),
      appt("2026-12-01", "10:00", 5000, "CASH", null, [
        { serviceId: "s1", name: "Corte", priceCents: 3500 },
        { serviceId: "s2", name: "Barba", priceCents: 1500 },
      ]),
    ];
    expect(totalsOf(rows)).toEqual({ revenueCents: 8500, count: 2, courtesyCount: 0, averageTicketCents: 4250 });
    expect(byService(rows)).toEqual([
      { name: "Corte", count: 2, revenueCents: 7000 },
      { name: "Barba", count: 1, revenueCents: 1500 },
    ]);
    expect(byPayment(rows, ["PIX", "CASH", "DEBIT"])).toEqual([
      { method: "PIX", count: 1, revenueCents: 3500 },
      { method: "CASH", count: 1, revenueCents: 5000 },
      { method: "DEBIT", count: 0, revenueCents: 0 },
    ]);
  });

  it("weekday × hour grid and day by day", () => {
    // 2026-12-04 is a Friday (5).
    const grid = weekdayHourGrid([appt("2026-12-04", "14:30", 100), appt("2026-12-04", "14:00", 100), appt("2026-12-06", "09:00", 100)]);
    expect(grid[5]?.[14]).toBe(2);
    expect(grid[0]?.[9]).toBe(1);
    expect(grid.flat().reduce((s, n) => s + n, 0)).toBe(3);
    expect(byDay([appt("2026-12-02", "10:00", 100)], { from: "2026-12-01", to: "2026-12-03" })).toEqual([
      { date: "2026-12-01", revenueCents: 0, count: 0 },
      { date: "2026-12-02", revenueCents: 100, count: 1 },
      { date: "2026-12-03", revenueCents: 0, count: 0 },
    ]);
  });

  it("best clients and clients gone for more than 30 days", () => {
    const clients = new Map([
      ["c1", { name: "João", note: "da rua 10" }],
      ["c2", { name: "João", note: null }],
    ]);
    const rows = [appt("2026-12-01", "09:00", 3000, "PIX", "c1"), appt("2026-12-02", "09:00", 3000, "PIX", "c1"), appt("2026-12-02", "10:00", 9000, "PIX", "c2")];
    expect(topClients(rows, clients)).toEqual([
      { id: "c2", name: "João", note: null, visits: 1, totalCents: 9000 },
      { id: "c1", name: "João", note: "da rua 10", visits: 2, totalCents: 6000 },
    ]);
    const gone = goneClients(
      [
        { name: "A", lastVisit: "2026-11-04" },
        { name: "B", lastVisit: "2026-11-03" },
        { name: "C", lastVisit: null },
        { name: "D", lastVisit: "2026-09-01" },
      ],
      "2026-12-04",
      30,
    );
    expect(gone.map((c) => [c.name, c.daysAway])).toEqual([
      ["D", 94],
      ["B", 31],
    ]);
  });
});
