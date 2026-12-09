/**
 * Offline demo: `npm run demo`
 *
 * Runs the briefing tool directly on two public example pages — no
 * MongoDB, no model key, no agent run. This is the fastest way to see
 * what the package does, and it is also what the test suite exercises.
 */
import { buildDailyBriefingTool } from './tool'

const EXAMPLE_URLS = [
    // Markdown source, returned as-is: a good briefing source.
    'https://raw.githubusercontent.com/jbarcosdev/openloops/main/README.md',
    // A tiny plain HTML page.
    'https://example.com',
]

async function main(): Promise<void> {
    const { data } = await buildDailyBriefingTool.run({ urls: EXAMPLE_URLS })
    console.log(data.briefing)
}

main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
})
