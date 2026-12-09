# daily-briefing-agent

A small [openloops](https://github.com/jbarcosdev/openloops) agent that
reads a list of URLs and returns a short plain-language daily briefing —
the openloops / TypeScript version of a morning briefing agent
（戰情早報）.

One custom tool, one agent factory, one test. Nothing else.

## What it is

- **`build_daily_briefing`** — the one custom tool. Takes a list of URLs
  (at most 10), fetches each one, extracts the key points and assembles
  a Markdown briefing with one section per source. A source that fails to
  load is reported in the briefing instead of killing it. The tool is
  deterministic: no model call happens inside it, so the briefing is
  always traceable to the pages it quotes.
- **`createDailyBriefingAgent()`** — builds the agent: `AgiLoop` +
  `fetch_url` (openloops' built-in page reader) + `build_daily_briefing`
  + the `blockCard` / `blockEmail` input guards, so a message containing
  a card number or an email address never reaches the model.
- **`runDailyBriefing(agent, urls)`** — one turn of that agent over a
  list of URLs, returning its final answer.

## Install

```sh
npm install daily-briefing-agent
```

## Demo (no keys, no database)

```sh
npm run demo
```

Runs the briefing tool directly on two public example pages and prints
the briefing. This is the fastest way to see what the package does.

## Use the tool on its own

```ts
import { buildDailyBriefingTool } from 'daily-briefing-agent'

const { data } = await buildDailyBriefingTool.run({
    urls: ['https://example.com', 'https://news.ycombinator.com'],
})
console.log(data.briefing)
```

## Use the full agent

A live agent run needs two things the offline demo does not:

1. **MongoDB** — openloops persists every chat, task and tool call
   there. Set `OPENLOOPS_DB_URI` (see `.env.example`).
2. **A model key** — by default Anthropic `claude-haiku-5-5`
   (`ANTHROPIC_API_KEY`). Or pass a model to the factory, or set
   `LLM_FALLBACK_PROVIDER` + `LLM_FALLBACK_MODEL`.

```ts
import { createDailyBriefingAgent, runDailyBriefing } from 'daily-briefing-agent'

const briefingAgent = createDailyBriefingAgent({
    userId: 'you',
    // model: { provider: 'openai', model: 'gpt-4o-mini' },
})
const answer = await runDailyBriefing(briefingAgent, [
    'https://example.com',
])
console.log(answer)
```

```sh
npm run demo:agent   # same thing over the example URLs; exits with a
                     # clear message when MongoDB or a model key is missing
```

### A note on local models

openloops resolves models through pi-ai's builtin providers, and pi-ai
1.8.0 (the version openloops 0.27.0 depends on) has no Ollama
provider — so there is no `ollama:…` model to choose, and this package
does not claim otherwise. Any pi-ai builtin provider works
(`anthropic`, `openai`, `google`, …) with its API key.

## Tests

```sh
npm test
```

The tests run the tool against a tiny local HTTP server and only
construct the agent — they need no network service, no database and no
model key.

## Publishing

Releases are published to npm from GitHub Actions with
[trusted publishing](https://docs.npmjs.com/trusted-publishers)
(OIDC, no long-lived token). Push a tag `v*` and the `publish`
workflow builds, tests and runs `npm publish --provenance --access public`.

One-time setup, in the npm web UI: package Settings → Publishing →
add this repository as a trusted publisher (owner `JungluChen`, repo
`daily-briefing-agent`, workflow `publish.yml`, environment left empty).
Until that link exists the workflow fails at the publish step — that is
expected, not a bug.

## License

MIT. `openloops` itself is Apache-2.0; see its
[LICENSE](https://github.com/jbarcosdev/openloops/blob/main/LICENSE).
