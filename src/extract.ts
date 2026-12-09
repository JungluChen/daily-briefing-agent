/**
 * Plain fetching + extractive summarising for the briefing tool.
 *
 * These are pure, deterministic helpers on purpose: the briefing tool can
 * run (and be tested) without any model, and the agent then presents the
 * result in plain language. No JavaScript is executed and no page is
 * rendered — a page that builds its content in the browser comes back
 * mostly empty, exactly like openloops' own fetchUrlTool.
 */

/** One source after it has been read (or after the read failed). */
export interface SourceBriefing {
    url: string
    /** Page title when one could be found, otherwise the URL itself. */
    title: string
    /** Up to `maxPoints` short key points, in page order. */
    points: string[]
    /** False when the fetch or the parse failed; `error` then says why. */
    ok: boolean
    error?: string
}

const FETCH_TIMEOUT_MS = 15_000
const MAX_BODY_BYTES = 10_000_000
const MAX_POINTS_PER_SOURCE = 5
const MAX_POINT_CHARS = 280

/**
 * Fetch a URL as text. Follows redirects (the default fetch behaviour),
 * times out after 15 s and refuses bodies over 10 MB — the same limits
 * openloops' fetchUrlTool uses, so the two tools behave alike.
 */
export async function fetchPageText(url: string): Promise<string> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
    try {
        const res = await fetch(url, {
            signal: controller.signal,
            headers: { Accept: 'text/markdown, text/html, text/plain, */*' },
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const contentType = res.headers.get('content-type') ?? ''
        if (!/text|json|xml|markdown/.test(contentType) && contentType !== '') {
            throw new Error(`unsupported content type: ${contentType}`)
        }
        const text = await res.text()
        if (text.length > MAX_BODY_BYTES) throw new Error('page too large')
        return text
    } finally {
        clearTimeout(timer)
    }
}

/**
 * Turn HTML into readable plain text. Scripts, styles and comments are
 * dropped; headings become `# ...`, list items become `- ...` and links
 * become `text (absolute url)` — the same conventions fetchUrlTool uses.
 * Markdown / plain text passes through unchanged.
 */
export function htmlToText(html: string): string {
    if (!/<[a-z][\s\S]*>/i.test(html)) return html
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
    let text = html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi, '\n# $1\n')
        .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '\n- $1')
        .replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&nbsp;/g, ' ')
    if (titleMatch) text = `# ${titleMatch[1].trim()}\n${text}`
    return text
        .split('\n')
        .map((line) => line.replace(/[ \t]+/g, ' ').trim())
        .filter((line) => line.length > 0)
        .join('\n')
}

/**
 * Pick the key points of a page, in page order: the title first, then the
 * first meaningful lines (headings and opening sentences of each section).
 * This is extractive, not generative — it quotes the page, it never
 * invents. The agent is what turns these points into a polished briefing.
 */
export function extractKeyPoints(text: string, maxPoints = MAX_POINTS_PER_SOURCE): string[] {
    const points: string[] = []
    const seen = new Set<string>()
    let skippedFirstHeading = false
    for (const rawLine of text.split('\n')) {
        const isHeading = /^#+\s/.test(rawLine)
        const line = rawLine.replace(/^#+\s*/, '').replace(/^-\s*/, '').trim()
        // The first heading is the page title, already used as the section
        // header — skip it. Later headings are real content, so they count
        // as points even when short; body lines need substance (nav labels,
        // buttons and dates are short).
        if (isHeading && !skippedFirstHeading) {
            skippedFirstHeading = true
            continue
        }
        if (isHeading ? line.length < 5 : line.length <= 40) continue
        // Keep the first sentence when a line rambles on.
        const firstSentence = line.split(/(?<=[.!?])\s+/)[0] ?? line
        const point = firstSentence.length > MAX_POINT_CHARS
            ? `${firstSentence.slice(0, MAX_POINT_CHARS - 1)}…`
            : firstSentence
        const key = point.toLowerCase()
        if (seen.has(key)) continue
        seen.add(key)
        points.push(point)
        if (points.length >= maxPoints) break
    }
    return points
}

/** Fetch one URL and reduce it to a `SourceBriefing`. Never throws: a failed read is reported in the result, so one dead link cannot kill the whole briefing. */
export async function summariseSource(url: string): Promise<SourceBriefing> {
    try {
        const raw = await fetchPageText(url)
        const text = htmlToText(raw)
        const titleMatch = text.match(/^#\s+(.+)$/m)
        const title = titleMatch ? titleMatch[1].trim() : url
        return { url, title, points: extractKeyPoints(text), ok: true }
    } catch (error) {
        return {
            url,
            title: url,
            points: [],
            ok: false,
            error: error instanceof Error ? error.message : String(error),
        }
    }
}
