# Token usage

Draculytics was written with Claude Code. This counts this project only, up to the three example files.

| Day | Model | Input | Output | Cache written | Cache read | Total | Cost |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2026-12-31 | claude-opus-5-6 | 251 | 359,830 | 919,963 | 22,596,709 | 23,876,753 | $19.08 |
| 2027-01-01 | claude-opus-5-6 | 58 | 35,440 | 350,683 | 3,534,736 | 3,920,917 | $4.22 |

Total: 27,797,670 tokens, $23.30 at API list prices.

```sh
CCUSAGE_TELEMETRY_DISABLED=1 npx -y ccusage@latest claude daily --instances --json
```
