import { describe, it, expect } from "vitest"
import { toLocalISODate, lastDayOfMonth, monthsInRange, monthLabel, dayKeyOf, isFutureDate, daysAgo } from "../../src/utils/dates"

describe("dates (fuseau Africa/Tunis)", () => {
  it("minuit et demi à Tunis reste le même jour", () => {
    // 1er décembre 2026 00:30 heure locale
    expect(toLocalISODate(new Date(2026, 11, 1, 0, 30))).toBe("2026-12-01")
  })
  it("dernier jour du mois, années bissextiles comprises", () => {
    expect(lastDayOfMonth("2026-02")).toBe("2026-02-28")
    expect(lastDayOfMonth("2028-02")).toBe("2028-02-29")
    expect(lastDayOfMonth("2026-12")).toBe("2026-12-31")
  })
  it("plage de mois sur deux années", () => {
    expect(monthsInRange("2026-11", "2027-02")).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"])
  })
  it("libellé arabe", () => {
    expect(monthLabel("2026-12")).toBe("ديسمبر 2026")
  })
  it("jour de la semaine", () => {
    expect(dayKeyOf("2026-12-05")).toBe("sat")
  })
  it("date future", () => {
    expect(isFutureDate("2026-12-06", "2026-12-05")).toBe(true)
    expect(isFutureDate("2026-12-05", "2026-12-05")).toBe(false)
  })
  it("il y a n jours", () => {
    expect(daysAgo(30, new Date(2026, 11, 5))).toBe("2026-11-05")
  })
})
