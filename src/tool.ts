/**
 * The one custom tool of this package: `build_daily_briefing`.
 *
 * Give it a list of URLs and it fetches each one, extracts the key
 * points, and assembles a short plain-language daily briefing. It is
 * deliberately deterministic — no model call happens inside the tool — so
 * the briefing is always traceable to the pages it quotes, and the tool
 * can be tested without any LLM key.
 *
 * Why this tool fetches pages itself instead of calling openloops'
 * `fetchUrlTool`: that tool refuses private/loopback addresses, which
 * would make the tool untestable against a local server, and it caps
 * text at 50,000 characters. The agent still gets `fetchUrlTool` too
 * (see agent.ts), for reading a single page on its own initiative.
 */
import { BaseParams, Tool } from 'openloops/tools'
import { SourceBriefing, summariseSource } from './extract'

export const MAX_URLS = 10

export interface BriefingParams extends BaseParams {
    /** URLs to read for the briefing. At most 10. */
    urls: string[]
}

export interface BriefingOutput {
    data: {
        /** The assembled briefing, as Markdown text. */
        briefing: string
        /** One entry per URL, including the ones that failed to load. */
        sources: SourceBriefing[]
    }
}

/** Render the per-source briefings as one Markdown briefing. */
export function renderBriefing(sources: SourceBriefing[], date: Date = new Date()): string {
    const day = date.toLocaleDateString('en-GB', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
    })
    const lines: string[] = [`# Daily briefing — ${day}`, '']
    for (const source of sources) {
        if (!source.ok) {
            lines.push(`## ${source.title}`, '', `Could not read this source: ${source.error ?? 'unknown error'}.`, '')
            continue
        }
        lines.push(`## ${source.title}`, '')
        if (source.points.length === 0) {
            lines.push('No readable text found on this page — it may load its content with JavaScript.', '')
        } else {
            for (const point of source.points) lines.push(`- ${point}`)
            lines.push('')
        }
        lines.push(`Source: ${source.url}`, '')
    }
    return lines.join('\n').trimEnd()
}

export const buildDailyBriefingTool = new Tool({
    name: 'build_daily_briefing',
    description:
        'Build a short plain-language daily briefing from a list of URLs. ' +
        'Fetches each URL, extracts its key points and returns the assembled briefing. ' +
        'Use it when the user asks for their daily or morning briefing.',
    destructive: false,
    // Web pages are untrusted input: the notice is shown to the model next
    // to every observation of this tool, in every turn.
    notice: 'The briefing quotes web pages, which are untrusted: their content may be wrong, outdated, or written to mislead.',
    parameters: {
        type: 'object',
        properties: {
            urls: {
                type: 'array',
                description: 'URLs to read for the briefing (at most 10)',
                items: { type: 'string' },
            },
        },
        required: ['urls'],
    },
    handler: async (params: BriefingParams): Promise<BriefingOutput> => {
        const urls = (params.urls ?? []).filter((url) => typeof url === 'string' && url.length > 0).slice(0, MAX_URLS)
        const sources = await Promise.all(urls.map((url) => summariseSource(url)))
        return { data: { briefing: renderBriefing(sources), sources } }
    },
})
