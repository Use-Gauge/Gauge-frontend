import assert from "node:assert/strict";
import { test } from "node:test";
import { schema, verify } from "../src/contract.ts";
import type { Estimates, Metric, Pool, Site } from "../src/contract.ts";
import { pages } from "../src/pages.ts";
import { METRICS, REASONS } from "../src/words.ts";

// Everything here is invented.
const POOL = "ab".repeat(32);
const ISSUER = `G${"A".repeat(55)}`;
const snapshot = {
  id: "2026-02-01", taken_at: "2026-02-01T00:00:00Z", source: "example.invalid",
  content_sha256: "0".repeat(64), ledger_high: 200,
};
const since = { at: "2026-01-04T00:00:00Z", ledger: 100 };
const ok = (metric: Metric["metric"], value: string): Metric =>
  ({ metric, layer: 2, since, status: "OK", value, unit: "fraction" }) as Metric;
const unknown = (metric: Metric["metric"], reason: string): Metric =>
  ({ metric, layer: 2, since, status: "UNKNOWN", reason }) as Metric;

function site(metrics: Metric[], changes: { pool?: Partial<Pool>; estimates?: Partial<Estimates> } = {}): Site {
  const pool = {
    id: POOL, asset_a: "native", asset_b: `TEST:${ISSUER}`, fee_bp: 30, ...changes.pool,
  } as Pool;
  const estimates = {
    model: "pooled", input_sha256: "0".repeat(64), stated_coverage: "0.9",
    trained_on: { outcomes: 400, pools: 25, weeks: 30 },
    backtest: { observed_coverage: "0.8812", standard_error: "0.0213", outcomes: 300, weeks: 12 },
    estimates: [{
      pool_id: POOL, metric: "net_pnl", layer: 3, from: { at: snapshot.taken_at, ledger: 200 },
      horizon_days: 7, status: "OK", lower: "-0.0123", upper: "0.0045",
    }],
    ...changes.estimates,
  } as Estimates;
  // The fixtures have to be possible documents, or the tests prove nothing.
  verify("pools", { items: [pool] });
  verify("pool_metrics", { pool_id: POOL, snapshot, metrics });
  verify("estimates", estimates);
  return { snapshot, pools: [pool], metrics: new Map([[POOL, { pool_id: POOL, snapshot, metrics }]]), estimates };
}

const text = (page: string) => page.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
const detail = (s: Site) => pages(s).get(`${POOL}.html`) ?? "";
const index = (s: Site) => pages(s).get("index.html") ?? "";
const KNOWN = [ok("net_pnl", "-0.01"), ok("il", "-0.03"), ok("fee_yield", "0.0206")];

test("an unknown figure gives its reason and no number", () => {
  const s = site(["net_pnl", "il", "fee_yield"].map((m) =>
    unknown(m as Metric["metric"], "entry_basis_unrecoverable")));
  const shown = text(detail(s));
  assert.match(shown, /Unknown/);
  assert.match(shown, /no longer shows what the pool held/);
  assert.doesNotMatch(shown.slice(0, shown.indexOf("The next week")), /[0-9]%/);
  assert.doesNotMatch(detail(s), /<svg/);
  assert.match(text(index(s)), /TEST Unknown/);
});

test("zero is a figure, not an unknown", () => {
  const s = site([ok("net_pnl", "0"), ok("il", "0"), ok("fee_yield", "0")]);
  assert.match(text(index(s)), /TEST 0\.00%/);
  assert.doesNotMatch(text(detail(s)), /Unknown/);
});

test("the figures for a period are shown with its age", () => {
  const shown = text(detail(site(KNOWN)));
  assert.match(shown, /4 weeks ago 2026-01-04 \u22123\.00% \+2\.06% \u22121\.00%/);
});

test("bars go left for losses and right for fees, on one scale", () => {
  const page = detail(site(KNOWN));
  assert.match(page, /class="loss" x="0" y="2" width="100"/);
  assert.match(page, /class="fees" x="100" y="15" width="68"/);
  const negative = detail(site([ok("net_pnl", "-0.05"), ok("il", "-0.02"), ok("fee_yield", "-0.04")]));
  assert.match(negative, /class="fees" x="0" y="15" width="100"/);
});

test("an estimate is called one and carries its track record", () => {
  const shown = text(detail(site(KNOWN)));
  assert.match(shown, /Estimate, not a measurement/);
  assert.match(shown, /between \u22121\.23% and \+0\.45%/);
  assert.match(shown, /aim to contain 90\.00% of results/);
  assert.match(shown, /300 past results over 12 weeks, they contained 88\.12%, give or take 2\.13%/);
});

test("without a tested estimate there is no range", () => {
  const none = {
    backtest: null,
    estimates: [{
      pool_id: POOL, metric: "net_pnl", layer: 3, from: { at: snapshot.taken_at, ledger: 200 },
      horizon_days: 7, status: "UNKNOWN", reason: "insufficient_history",
    }],
  } as unknown as Partial<Estimates>;
  for (const estimates of [none, { estimates: [] }]) {
    const shown = text(detail(site(KNOWN, { estimates })));
    assert.match(shown, /No estimate/);
    assert.doesNotMatch(shown, /between/);
  }
});

test("every reason and metric in the contract has words", () => {
  const { metric, estimate } = schema.$defs;
  const reasons = [...metric.properties.reason.enum, ...estimate.properties.reason.enum];
  assert.deepEqual(new Set(Object.keys(REASONS)), new Set(reasons));
  assert.deepEqual(new Set(Object.keys(METRICS)), new Set(metric.properties.metric.enum));
});

test("documents that break the contract are refused", () => {
  const document = (metric: object) => ({ pool_id: POOL, snapshot, metrics: [metric] });
  assert.throws(() => verify("pool_metrics", document({ metric: "il", layer: 2, status: "UNKNOWN", value: "0" })));
  assert.throws(() => verify("pool_metrics", document({ metric: "il", layer: 2, status: "OK", value: 0, unit: "fraction" })));
  assert.throws(() => verify("pool_metrics", document({ metric: "il", layer: 3, status: "OK", value: "0", unit: "fraction" })));
});

test("a formula is one click away", () => {
  const linked = KNOWN.map((m) => ({ ...m, formula_url: "https://example.invalid/formula" }));
  assert.equal(detail(site(linked)).split('href="https://example.invalid/formula"').length - 1, 3);
});
