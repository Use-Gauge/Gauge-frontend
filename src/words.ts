import type { MetricName } from "./contract.ts";

/** Why a figure is missing, for a reader. Every code in the contract is here. */
export const REASONS: Record<string, string> = {
  entry_basis_unrecoverable: "The ledger history no longer shows what the pool held at the start of this period.",
  pool_drained: "The pool was empty, so it had no price.",
  holder_set_incomplete: "Not every holder could be listed.",
  single_holder: "Only one account holds the pool.",
  insufficient_observations: "There were too few trades.",
  input_not_recorded: "The data this needs was not collected.",
  insufficient_history: "There is not enough history to give a range that could be tested.",
};

export function reason(code: string): string {
  const words = REASONS[code];
  if (!words) throw new Error(`no words for the reason ${code}`);
  return words;
}

export const METRICS: Record<MetricName, string> = {
  net_pnl: "Result against holding",
  il: "Lost to price moves",
  fee_yield: "Earned in fees",
  hhi: "How concentrated ownership is",
  top_holder_share: "Largest holder's share",
  max_drawdown: "Largest fall in price",
  realised_vol: "How much the price moves",
};

export function code(asset: string): string {
  return asset === "native" ? "XLM" : (asset.split(":")[0] ?? asset);
}
