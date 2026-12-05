import { describe, expect, it } from "vitest";
import { compareSearchConsole, PROPERTY, SCOPES } from "./search-console-evidence.mjs";
const releaseDate = "2026-11-01";
const report = (after = false) => ({
  schemaVersion: 1, property: PROPERTY, searchType: "web", finalized: true, filterSet: "p3.6-v1",
  period: after ? { start: "2026-11-02", end: "2026-11-29" } : { start: "2026-10-04", end: "2026-10-31" },
  rows: SCOPES.map(scope => ({ scope, clicks: 200, impressions: 2000, position: 8 })),
});
describe("Search Console offline evidence", () => {
  it("compares matched 28-day windows without summing overlapping aggregates", () => {
    const after = report(true);
    after.rows[0] = { scope: "all", clicks: 220, impressions: 4000, position: 7 };
    const result = compareSearchConsole(report(), after, releaseDate);
    expect(result.status).toBe("OBSERVED");
    expect(result.scopes[0]).toMatchObject({ before: { clicks: 200, ctrPercent: 10 }, after: { clicks: 220, ctrPercent: 5.5 },
      delta: { clicks: 20, clicksPercent: 10, ctrPercentagePoints: -4.5, position: -1 } });
    expect(result.scopes).toHaveLength(7);
  });
  it("refuses incorrect property, search type, incomplete data, filter or date windows", () => {
    for (const before of [{ ...report(), property: "sc-domain:other.test" },
      { ...report(), searchType: "image" }, { ...report(), finalized: false },
      { ...report(), filterSet: "different" },
      { ...report(), period: { start: "2026-02-30", end: "2026-03-29" } },
      { ...report(), period: { start: "2026-10-05", end: "2026-10-31" } }]) {
      expect(compareSearchConsole(before, report(true), releaseDate).status).toBe("BLOCKED");
    }
    expect(compareSearchConsole(report(), report(true), "2026-11-02").status).toBe("BLOCKED");
  });
  it("blocks missing, invalid or duplicate scope evidence instead of inferring zero", () => {
    const after = report(true);
    after.rows.pop();
    expect(compareSearchConsole(report(), after, releaseDate)).toMatchObject({ status: "BLOCKED" });
    after.rows.push(after.rows[0]);
    expect(compareSearchConsole(report(), after, releaseDate).status).toBe("BLOCKED");
    const bad = report(true);
    bad.rows[1].impressions = 1;
    expect(compareSearchConsole(report(), bad, releaseDate).scopes[1].status).toBe("MISSING");
  });
  it("handles zero impressions and percentage change from zero explicitly", () => {
    const before = report(), after = report(true);
    before.rows[0] = { scope: "all", clicks: 0, impressions: 0, position: null };
    after.rows[0] = { scope: "all", clicks: 0, impressions: 0, position: null };
    expect(compareSearchConsole(before, after, releaseDate).scopes[0]).toMatchObject({
      before: { ctrPercent: null }, delta: { clicksPercent: null, impressionsPercent: null, position: null, ctrPercentagePoints: null } });
  });
  it("flags meaningful declines for review but does not infer causality", () => {
    const after = report(true);
    after.rows[0] = { scope: "all", clicks: 140, impressions: 1600, position: 10 };
    expect(compareSearchConsole(report(), after, releaseDate)).toMatchObject({ status: "REVIEW" });
    expect(compareSearchConsole(report(), after, releaseDate).scopes[0].signals).toEqual(["clicks-decrease", "impressions-decrease"]);
  });
});
