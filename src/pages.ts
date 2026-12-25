import type { Estimate, Estimates, Metric, MetricName, Moment, Pool, Site, Snapshot } from "./contract.ts";
import { amount, largest, percent, steps } from "./decimal.ts";
import { html } from "./html.ts";
import type { Html } from "./html.ts";
import { METRICS, code, reason } from "./words.ts";

const CORE = "https://github.com/Use-Gauge/Gauge-core";
const AI = "https://github.com/Use-Gauge/Gauge-ai";

/** Every page, by file name. */
export function pages(site: Site): Map<string, string> {
  const out = new Map([["index.html", index(site)]]);
  for (const pool of site.pools) out.set(`${pool.id}.html`, detail(site, pool));
  return out;
}

function layout(title: string, body: Html): string {
  return html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; base-uri 'none'; form-action 'none'">
<title>${title}</title>
<link rel="stylesheet" href="style.css">
</head>
<body>
<header><a href="index.html">Gauge</a> <a href="${CORE}">How it is calculated</a></header>
<main>
${body}
</main>
<footer>History and estimates, not advice. Figures compare a pool deposit with keeping the same two assets. A
position can beat holding and still lose money if both assets fall.</footer>
</body>
</html>
`.toString();
}

const day = (moment: string): string => moment.slice(0, 10);
const pair = (pool: Pool): string => `${code(pool.asset_a)} / ${code(pool.asset_b)}`;

function metrics(site: Site, pool: Pool): Metric[] {
  return site.metrics.get(pool.id)?.metrics ?? [];
}

/** The start of each measured period, most recent first. */
function periods(all: Metric[]): Moment[] {
  return all.flatMap((m) => (m.metric === "net_pnl" && m.since ? [m.since] : []));
}

function find(all: Metric[], name: MetricName, since: Moment): Metric | undefined {
  return all.find((m) => m.metric === name && m.since?.at === since.at);
}

function weeks(since: Moment, snapshot: Snapshot): string {
  const days = (Date.parse(snapshot.taken_at) - Date.parse(since.at)) / 86_400_000;
  return `${Math.round(days / 7)} weeks`;
}

function figure(metric: Metric | undefined): Html {
  return metric?.status === "OK"
    ? html`<span class="figure">${percent(metric.value)}</span>`
    : html`<span class="unknown">Unknown</span>`;
}

function index(site: Site): string {
  const columns = periods(metrics(site, site.pools[0] ?? { id: "", asset_a: "", asset_b: "" }));
  return layout("Gauge: did the pool beat holding?", html`
<h1>Did the pool beat holding?</h1>
<p class="lead">Put two assets in a Stellar liquidity pool and you earn fees, but you lose when their
prices drift apart. This shows which one won, for a deposit made some weeks ago and valued
on ${day(site.snapshot.taken_at)}.</p>
<div class="table"><table>
<thead><tr><th scope="col">Pool</th>${columns.map((c) => html`<th scope="col">Deposited<br>${weeks(c, site.snapshot)} ago</th>`)}</tr></thead>
<tbody>
${site.pools.map((pool) => {
    const all = metrics(site, pool);
    return html`<tr><th scope="row"><a href="${pool.id}.html">${pair(pool)}</a></th>${columns.map((c) => html`<td>${figure(find(all, "net_pnl", c))}</td>`)}</tr>\n`;
  })}
</tbody></table></div>
<p>A plus means the deposit was worth more than simply keeping both assets. A minus means it was worth less.
<strong>Unknown is not zero.</strong> Open a pool to see why a figure is missing.</p>
<h2>Which pools these are</h2>
<p>${site.pools.length} of the many thousands of pools on Stellar, chosen by a fixed rule: the largest, some with
no XLM, some very small, and some that had gone quiet. They are not recommendations and not an average. Pools that
had already closed when the list was made are missing, which may make past results look better than they were.</p>
${provenance(site.snapshot)}
`);
}

function detail(site: Site, pool: Pool): string {
  const all = metrics(site, pool);
  const others = all.filter((m) => !m.since);
  const estimate = site.estimates.estimates.find((e) => e.pool_id === pool.id);
  return layout(`${pair(pool)}: Gauge`, html`
<h1>${pair(pool)}</h1>
<p class="lead">${pool.reserve_a !== undefined && pool.reserve_b !== undefined
    ? html`The pool held ${amount(pool.reserve_a)} ${code(pool.asset_a)} and ${amount(pool.reserve_b)} ${code(pool.asset_b)} on ${day(site.snapshot.taken_at)}.`
    : "What the pool holds now was not collected."}</p>
<h2>What a deposit would have done</h2>
${results(site.snapshot, all)}
<h2>The next week</h2>
${range(site.estimates, estimate)}
<h2>Other measures</h2>
<dl>${others.map((m) => html`<div><dt>${formula(m, METRICS[m.metric])}</dt><dd>${m.status === "OK" ? m.value : reason(m.reason)}</dd></div>`)}</dl>
<h2>The pool</h2>
<dl>
<div><dt>Asset 1</dt><dd><code>${pool.asset_a}</code></dd></div>
<div><dt>Asset 2</dt><dd><code>${pool.asset_b}</code></dd></div>
<div><dt>Pool id</dt><dd><code>${pool.id}</code></dd></div>
</dl>
${provenance(site.snapshot)}
`);
}

function formula(metric: Metric, words: string): Html {
  return metric.formula_url ? html`<a href="${metric.formula_url}">${words}</a>` : html`${words}`;
}

const HALF = 100;

function results(snapshot: Snapshot, all: Metric[]): Html {
  const rows = periods(all).map((since) => ({
    since,
    net: find(all, "net_pnl", since),
    il: find(all, "il", since),
    fees: find(all, "fee_yield", since),
  }));
  const first = rows[0];
  if (!first?.net || !first.il || !first.fees) return html`<p>No period has been measured.</p>`;
  const scale = largest(rows.flatMap((r) => [r.il, r.fees]).flatMap((m) => (m?.status === "OK" ? [m.value] : [])));
  const known = rows.some((r) => r.net?.status === "OK");
  const why = new Set(rows.flatMap((r) => [r.net, r.il, r.fees]).flatMap((m) => (m?.status === "UNKNOWN" ? [m.reason] : [])));
  return html`${known ? html`<p class="legend"><span class="key loss"></span> lost to price moves
<span class="key fees"></span> earned in fees</p>` : ""}
<div class="table"><table>
<thead><tr><th scope="col">Deposited</th><th scope="col">${formula(first.il, METRICS.il)}</th><th scope="col" class="bar"><span class="hidden">Drawn to scale</span></th><th scope="col">${formula(first.fees, METRICS.fee_yield)}</th><th scope="col">${formula(first.net, METRICS.net_pnl)}</th></tr></thead>
<tbody>
${rows.map((r) => html`<tr><th scope="row">${weeks(r.since, snapshot)} ago<br><small>${day(r.since.at)}</small></th><td>${figure(r.il)}</td><td class="bar">${bar(r.il, r.fees, scale)}</td><td>${figure(r.fees)}</td><td><strong>${figure(r.net)}</strong></td></tr>\n`)}
</tbody></table></div>
${[...why].map((w) => html`<p><strong>Why unknown:</strong> ${reason(w)}</p>`)}`;
}

/** Losses to the left of the line and fees to the right, on the table's scale. */
function bar(il: Metric | undefined, fees: Metric | undefined, scale: string): Html {
  if (il?.status !== "OK" || fees?.status !== "OK") return html``;
  const left = steps(il.value, scale, HALF);
  const right = steps(fees.value, scale, HALF);
  // Fees can come out below zero when others deposit at an uneven ratio.
  const start = fees.value.startsWith("-") ? HALF - right : HALF;
  return html`<svg viewBox="-2 0 ${2 * HALF + 4} 28" aria-hidden="true"><rect class="loss" x="${HALF - left}" y="2" width="${left}" height="11"/><rect class="fees" x="${start}" y="15" width="${right}" height="11"/><line x1="${HALF}" x2="${HALF}" y1="0" y2="28"/></svg>`;
}

function range(all: Estimates, estimate: Estimate | undefined): Html {
  if (estimate?.status !== "OK" || !all.backtest) {
    return html`<div class="estimate"><p><strong>No estimate.</strong> ${reason(estimate?.status === "UNKNOWN" ? estimate.reason : "input_not_recorded")}</p></div>`;
  }
  const share = (v: string) => percent(v).slice(1);
  const { backtest } = all;
  const pooled = all.model === "pooled";
  return html`<div class="estimate"><p><strong>Estimate, not a measurement.</strong> Against holding, a deposit
made on ${day(estimate.from.at)} would end ${estimate.horizon_days} days later between
<strong>${percent(estimate.lower)}</strong> and <strong>${percent(estimate.upper)}</strong>, if ${pooled ? "pools behave as they have" : "this pool behaves as it has"} before.${pooled ? " Every pool on this site gets the same range, because ranges made for each pool have not clearly done better." : ""}</p>
<p>These ranges aim to contain ${share(all.stated_coverage)} of results. Tested on ${backtest.outcomes} past results over
${backtest.weeks} weeks, they contained ${share(backtest.observed_coverage)}, give or take
${share(backtest.standard_error)}. <a href="${AI}">How this is tested</a>.</p></div>`;
}

function provenance(snapshot: Snapshot): Html {
  return html`<h2>Where this comes from</h2>
<p>Public ledger data from ${snapshot.source}, up to ledger ${snapshot.ledger_high ?? "unknown"}. Every figure can be
recalculated from one file, whose SHA-256 is <code>${snapshot.content_sha256}</code>.</p>`;
}
