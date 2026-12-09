/**
 * daily-briefing-agent — a small openloops agent that turns a list of URLs
 * into a short plain-language daily briefing.
 *
 * - `buildDailyBriefingTool`: the one custom tool. Fetches the URLs,
 *   extracts the key points and assembles the briefing. Deterministic,
 *   no model call inside, so it works (and is tested) without any key.
 * - `createDailyBriefingAgent()`: wires that tool together with
 *   openloops' `fetchUrlTool` and the `blockCard`/`blockEmail` input
 *   guards on an `AgiLoop` agent.
 * - `runDailyBriefing()`: one turn of that agent over a list of URLs.
 *
 * A live agent run needs MongoDB (`OPENLOOPS_DB_URI`) and a model key
 * (Anthropic by default); see `checkAgentRuntime()`. The tool on its
 * own needs neither.
 */
export { checkAgentRuntime, createDailyBriefingAgent, dailyBriefingGuards, runDailyBriefing } from './agent'
export type { DailyBriefingAgent, DailyBriefingAgentOptions } from './agent'
export { extractKeyPoints, fetchPageText, htmlToText, summariseSource } from './extract'
export type { SourceBriefing } from './extract'
export { buildDailyBriefingTool, MAX_URLS, renderBriefing } from './tool'
export type { BriefingOutput, BriefingParams } from './tool'
