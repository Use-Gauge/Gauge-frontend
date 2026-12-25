// The documents this site reads, checked against Gauge's data contract before
// anything is drawn. The types cover the fields used here.
import { readFileSync } from "node:fs";
import { Ajv2020 } from "ajv/dist/2020.js";

export interface Moment { at: string; ledger: number }

export interface Snapshot {
  id: string;
  taken_at: string;
  source: string;
  content_sha256: string;
  ledger_high?: number;
}

export interface Pool {
  id: string;
  asset_a: string;
  asset_b: string;
  reserve_a?: string;
  reserve_b?: string;
}

export type MetricName =
  | "il" | "fee_yield" | "net_pnl" | "hhi" | "top_holder_share" | "max_drawdown" | "realised_vol";

export type Metric = { metric: MetricName; since?: Moment; formula_url?: string } & (
  | { status: "OK"; value: string; unit: string }
  | { status: "UNKNOWN"; reason: string }
);

export interface PoolMetrics { pool_id: string; snapshot: Snapshot; metrics: Metric[] }

export type Estimate = { pool_id: string; from: Moment; horizon_days: number } & (
  | { status: "OK"; lower: string; upper: string }
  | { status: "UNKNOWN"; reason: string }
);

export interface Estimates {
  model: string;
  input_sha256: string;
  stated_coverage: string;
  backtest: { observed_coverage: string; standard_error: string; outcomes: number; weeks: number } | null;
  estimates: Estimate[];
}

export interface Site {
  snapshot: Snapshot;
  pools: Pool[];
  metrics: Map<string, PoolMetrics>;
  estimates: Estimates;
}

export const schema = JSON.parse(
  readFileSync(new URL("../contract/gauge-v0.json", import.meta.url), "utf8"),
);
const ajv = new Ajv2020({ strict: false, allErrors: true });
ajv.addSchema(schema, "gauge");

export function verify<T>(kind: string, document: unknown): T {
  if (!ajv.validate({ $ref: `gauge#/$defs/${kind}` }, document)) {
    throw new Error(`not valid ${kind}: ${ajv.errorsText()}`);
  }
  return document as T;
}

/** Reads what gauge-core exported and gauge-ai estimated. */
export function load(directory: string): Site {
  const read = (name: string): unknown => JSON.parse(readFileSync(`${directory}/${name}`, "utf8"));
  const [snapshot] = verify<Snapshot[]>("snapshots", read("snapshots.json"));
  if (!snapshot) throw new Error("there is no snapshot");
  const pools = verify<{ items: Pool[] }>("pools", read("pools.json")).items;
  const metrics = new Map(pools.map((pool) => {
    const found = verify<PoolMetrics>("pool_metrics", read(`pools/${pool.id}/metrics.json`));
    if (found.pool_id !== pool.id) throw new Error(`metrics for ${pool.id} describe another pool`);
    if (found.snapshot.id !== snapshot.id) throw new Error(`metrics for ${pool.id} are from another snapshot`);
    return [pool.id, found];
  }));
  const estimates = verify<Estimates>("estimates", read("estimates.json"));
  if (estimates.input_sha256 !== snapshot.content_sha256) {
    throw new Error("the estimates were made from different data");
  }
  return { snapshot, pools, metrics, estimates };
}
