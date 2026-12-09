/**
 * Full agent demo: `npm run demo:agent`
 *
 * Runs the whole agent (AgiLoop + both tools + guardrails) over the
 * example URLs and prints its final answer. Needs a live runtime:
 * MongoDB (`OPENLOOPS_DB_URI`) and a model key (`ANTHROPIC_API_KEY`
 * by default). When something is missing it says so and exits without
 * starting a run — it never fails with a stack trace about a database.
 *
 * Copy `.env.example` to `.env` and fill in what you use. This file
 * does not load `.env` for you; run it with your variables exported,
 * or install `dotenv` in your own app.
 */
import { checkAgentRuntime, createDailyBriefingAgent, runDailyBriefing } from './agent'

const EXAMPLE_URLS = [
    'https://raw.githubusercontent.com/jbarcosdev/openloops/main/README.md',
    'https://example.com',
]

async function main(): Promise<void> {
    const runtime = checkAgentRuntime()
    if (!runtime.ok) {
        console.error('Cannot run the agent yet — missing:')
        for (const item of runtime.missing) console.error(`  - ${item}`)
        console.error('The offline demo (`npm run demo`) needs none of this.')
        process.exit(2)
    }
    const briefingAgent = createDailyBriefingAgent()
    const answer = await runDailyBriefing(briefingAgent, EXAMPLE_URLS)
    console.log(answer ?? '(the agent returned no answer)')
}

main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
})
