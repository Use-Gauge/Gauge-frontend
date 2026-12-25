# gauge-frontend

A website that shows whether a Stellar liquidity pool beat simply holding its two assets.

**Status: pre-alpha, not hosted yet.** The data is real and was read on 25 December 2026. It
does not update by itself.

For each of 29 pools it shows what a deposit made 4, 13, 26 or 52 weeks earlier had lost to
price moves, earned in fees, and gained or lost overall, along with a tested range for the
next week.

## Run it

You need Node 22.18 or newer.

```sh
npm ci
npm run build
npx --yes serve dist
```

## Where the data comes from

| Files | Made by |
|---|---|
| `data/snapshots.json`, `data/pools.json`, `data/pools/` | `gauge_metrics.export` in [gauge-core](https://github.com/Use-Gauge/Gauge-core) |
| `data/estimates.json` | `gauge_ai estimate` in [gauge-ai](https://github.com/Use-Gauge/Gauge-ai) |

The site calculates no figures of its own. The build checks every document against the
[Gauge data contract](https://github.com/Use-Gauge/Gauge-contracts), and refuses estimates made
from different data than the results.

To update it, replace those files and build again.

## What it is careful about

- **Unknown is never zero.** A missing figure says "Unknown", and the pool's page says why.
- **Money is never a float.** Figures stay text from the ledger to the page.
- **Estimates look different from measurements**, and always carry how past ranges did.
- The pages have no scripts and load nothing from other sites.

## Limits

- 29 pools, picked in December 2026. Pools that had already closed are missing.
- Holder and trade measures are shown as unknown, because this data does not include them.
- Every pool currently has the same estimated range.

## Development

```sh
npm run check   # types
npm test        # no network
```

Apache-2.0. See [LICENSE](LICENSE).
