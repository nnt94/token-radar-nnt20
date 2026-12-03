# token-radar-nnt20

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/nnt94/token-radar-nnt20/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/nnt94/token-radar-nnt20/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token launch radar: every protocol DefiLlama tracks that records no token yet, ranked by an implied launch value priced off the tokens that already trade. Each category gets its own multiple — the median market-cap-to-TVL of its traded protocols, shrunk toward the global median — then growth, maturity and chain breadth adjust it. The board covers the whole 40-protocol watchlist plus the 160 strongest pre-token protocols below the floor, 200 rows, each with a six-step farm plan, in a static dashboard with a detail view per protocol and a separate Live tab for tokens that already trade.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

`main.ts` reads the sealed snapshot, writes the ranked board to `board.json`, the dashboard data to `data.js`, and copies `dashboard/` and `screenshots/` into the output, then writes `dossier.json` with the vendored make.fun library. Node 22.18 or later, standard library only, deterministic: two runs write the same bytes.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
