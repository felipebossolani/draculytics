# Token usage

Draculytics was written with Claude Code. This counts this project only, up to the first release.

| Day | Model | Input | Output | Cache written | Cache read | Total | Cost |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2026-12-31 | claude-opus-5-6 | 237 | 355,801 | 907,923 | 20,974,357 | 22,238,318 | $18.58 |

Total: 22,238,318 tokens, $18.58 at API list prices.

```sh
CCUSAGE_TELEMETRY_DISABLED=1 npx -y ccusage@latest claude daily --instances --json
```
