/**
 * Tests for daily-briefing-agent. Run with `npm test`.
 *
 * Nothing here needs a network service outside this process, a database
 * or a model key: the tool is exercised against a tiny local HTTP
 * server, and the agent factory is only constructed, never run.
 * (A live run needs MongoDB + a model key — see `checkAgentRuntime()`.)
 */
import assert from 'node:assert/strict'
import { createServer, type Server } from 'node:http'
import { after, before, describe, test } from 'node:test'
import { createDailyBriefingAgent, dailyBriefingGuards } from '../src/agent'
import { inputGuards } from 'openloops/guardrails'
import { extractKeyPoints, htmlToText } from '../src/extract'
import { buildDailyBriefingTool, renderBriefing } from '../src/tool'

const GOOD_PAGE = `<!doctype html><html><head><title>Test Gazette</title>
<style>body { color: red; }</style><script>console.log('noise')</script></head>
<body><h1>Morning headlines</h1>
<p>The city council approved a new tram line on Tuesday after a long debate about the budget and the route through the old town.</p>
<p>Scientists reported a breakthrough in battery storage that could halve the cost of grid-scale batteries within five years.</p>
<ul><li>Markets rose on strong earnings from the chip makers</li></ul>
</body></html>`

let server: Server
let baseUrl: string

before(async () => {
    server = createServer((req, res) => {
        if (req.url === '/good') {
            res.writeHead(200, { 'content-type': 'text/html' })
            res.end(GOOD_PAGE)
        } else {
            res.writeHead(404, { 'content-type': 'text/plain' })
            res.end('not found')
        }
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    if (typeof address !== 'object' || !address) throw new Error('test server did not start')
    baseUrl = `http://127.0.0.1:${address.port}`
})

after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()))
})

describe('htmlToText', () => {
    test('drops scripts and styles, keeps headings and list items', () => {
        const text = htmlToText(GOOD_PAGE)
        assert.ok(!text.includes('console.log'))
        assert.ok(!text.includes('color: red'))
        assert.ok(text.includes('# Morning headlines'))
        assert.ok(text.includes('- Markets rose'))
        assert.ok(text.includes('Test Gazette'))
    })
})

describe('extractKeyPoints', () => {
    test('returns the headings and opening lines in order, deduplicated and capped', () => {
        const points = extractKeyPoints(htmlToText(GOOD_PAGE), 3)
        assert.equal(points.length, 3)
        assert.equal(points[0], 'Morning headlines')
        assert.match(points[1] ?? '', /city council approved a new tram line/)
        assert.match(points[2] ?? '', /breakthrough in battery storage/)
    })
})

describe('renderBriefing', () => {
    test('renders a dated briefing with one section per source', () => {
        const out = renderBriefing(
            [
                { url: 'https://example.com', title: 'Example', points: ['First point.'], ok: true },
                { url: 'https://gone.example', title: 'https://gone.example', points: [], ok: false, error: 'HTTP 404' },
            ],
            new Date('2026-12-09T08:00:00+08:00'),
        )
        assert.match(out, /Daily briefing — Wednesday, 9 December 2026/)
        assert.match(out, /## Example\n\n- First point\./)
        assert.match(out, /Could not read this source: HTTP 404/)
    })
})

describe('buildDailyBriefingTool', () => {
    test('briefs a readable page and reports a dead link instead of failing', async () => {
        const { data } = await buildDailyBriefingTool.run({
            urls: [`${baseUrl}/good`, `${baseUrl}/missing`],
        })
        assert.match(data.briefing, /Morning headlines/)
        assert.match(data.briefing, /city council approved a new tram line/)
        assert.match(data.briefing, /Could not read this source: HTTP 404/)
        assert.equal(data.sources.length, 2)
        assert.equal(data.sources[0]?.ok, true)
        assert.equal(data.sources[0]?.title, 'Test Gazette')
        assert.equal(data.sources[1]?.ok, false)
    })

    test('reads at most 10 URLs', async () => {
        const { data } = await buildDailyBriefingTool.run({
            urls: Array.from({ length: 12 }, (_, i) => `${baseUrl}/good?${i}`),
        })
        assert.equal(data.sources.length, 10)
    })
})

describe('createDailyBriefingAgent', () => {
    test('wires both tools and both guards without a database', () => {
        const { agent } = createDailyBriefingAgent({ userId: 'test-user' })
        const names = agent.tools.map((tool) => tool.name)
        assert.ok(names.includes('fetch_url'))
        assert.ok(names.includes('build_daily_briefing'))
        assert.deepEqual(dailyBriefingGuards, [inputGuards.blockCard, inputGuards.blockEmail])
    })
})
