// Offline comparison of owner-transcribed Search Console reports.
// Do not query Google, store credentials, infer omitted rows, or sum overlapping
// property/page aggregations. No indexing or ranking guarantee.
export const PROPERTY = "https://optimges.com/";
export const SCOPES = ["all", "mobile", "desktop", "tablet", "en-pages", "vi-pages", "de-pages"];
const DAY = 86400000;
function day(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time : null;
}
function period(value) {
  const start = day(value?.start), end = day(value?.end);
  return start !== null && end !== null && end - start === 27 * DAY ? { start, end } : null;
}
function validMetric(row) {
  return row && Number.isSafeInteger(row.clicks) && row.clicks >= 0 &&
    Number.isSafeInteger(row.impressions) && row.impressions >= row.clicks &&
    (row.impressions === 0 ? row.position === null : Number.isFinite(row.position) && row.position >= 1);
}
function validReport(report) {
  return report && report.schemaVersion === 1 &&
    report.property === PROPERTY && report.searchType === "web" &&
    report.finalized === true && report.filterSet === "p3.6-v1" &&
    period(report.period) !== null &&
    Array.isArray(report.rows) && report.rows.length <= SCOPES.length &&
    report.rows.every(row => SCOPES.includes(row?.scope)) &&
    new Set(report.rows.map(row => row.scope)).size === report.rows.length;
}
function metrics(row) {
  return { clicks: row.clicks, impressions: row.impressions,
    ctrPercent: row.impressions ? row.clicks / row.impressions * 100 : null,
    position: row.position };
}
function deltaPercent(a, b) { return a === 0 ? null : (b - a) / a * 100; }
function difference(a, b) { return a === null || b === null ? null : b - a; }
export function compareSearchConsole(before, after, releaseDate) {
  const release = day(releaseDate);
  if (release === null || !validReport(before) || !validReport(after)) return { status: "BLOCKED", reason: "invalid-property-period-or-report", scopes: [] };
  const a = period(before.period), b = period(after.period);
  // Exclude the rollout date itself; do not compare overlapping date ranges.
  if (!(a.end < release && release < b.start)) return { status: "BLOCKED", reason: "windows-must-bracket-release-date", scopes: [] };
  const scopes = SCOPES.map(scope => {
    const previous = before.rows.find(row => row.scope === scope);
    const current = after.rows.find(row => row.scope === scope);
    if (!validMetric(previous) || !validMetric(current)) return { scope, status: "MISSING" };
    const old = metrics(previous), next = metrics(current);
    const clicksPercent = deltaPercent(old.clicks, next.clicks);
    const impressionsPercent = deltaPercent(old.impressions, next.impressions);
    // Advisory signals only; low-volume/zero baselines are not comparable.
    const signals = [];
    if (old.clicks >= 100 && clicksPercent <= -20) signals.push("clicks-decrease");
    if (old.impressions >= 1000 && impressionsPercent <= -20) signals.push("impressions-decrease");
    return { scope, status: signals.length ? "REVIEW" : "OBSERVED", before: old, after: next,
      delta: { clicks: next.clicks - old.clicks, impressions: next.impressions - old.impressions,
        clicksPercent, impressionsPercent, ctrPercentagePoints: difference(old.ctrPercent, next.ctrPercent),
        position: difference(old.position, next.position) }, signals };
  });
  return {
    status: scopes.some(row => row.status === "MISSING") ? "BLOCKED" : scopes.some(row => row.status === "REVIEW") ? "REVIEW" : "OBSERVED",
    property: PROPERTY, releaseDate, before: before.period, after: after.period, scopes,
    note: "Owner-provided Search Console aggregates only; not a causal release impact assessment or indexing/CWV acceptance.",
  };
}
