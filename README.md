# launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/aa13187236175-creator/launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/aa13187236175-creator/launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Launch Radar ranks 121 protocols that record no token in the sealed DefiLlama snapshot — all 40 watchlist protocols plus every other board-worthy one above $25M TVL — by an implied value computed from each protocol's own row: TVL × a stated category multiple × growth (7-day TVL change) × maturity (years tracked with no token) × breadth (chains). The static, offline dashboard is searchable, filterable and sortable, opens a detail view per protocol with the full factor breakdown, and gives every row a five-step farm plan with capital tiers, gas budgets and a weekly time commitment; the 416 protocols whose token already trades are set aside in their own strip, priced by the market, not the model.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>   # writes board.json, data.js, dashboard/, screenshots/ and dossier.json to out/
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=vrfeyenz&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
