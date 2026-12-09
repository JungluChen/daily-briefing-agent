/**
 * The agent factory: `createDailyBriefingAgent()`.
 *
 * One agent, two tools, two guardrails:
 * - `fetch_url` (built into openloops): reads a single web page as text.
 *   Free, needs no key, does not run JavaScript.
 * - `build_daily_briefing` (this package): reads a list of URLs and
 *   assembles the briefing. Deterministic, no model call inside.
 * - `blockCard` + `blockEmail` input guards: a message containing a
 *   card number or an email address never reaches the model.
 *
 * Two things this factory does NOT do, on purpose:
 * - It does not touch MongoDB itself — but `agent.run()` does: openloops
 *   persists every chat, task and tool call to MongoDB, so a live run
 *   needs `OPENLOOPS_DB_URI`. Constructing the agent works without it.
 * - It does not pick a local model. openloops resolves models through
 *   pi-ai's builtin providers, and pi-ai 1.8.0 (the version openloops
 *   0.27.0 depends on) has no Ollama provider, so there is no
 *   `ollama:…` model to choose. The model is therefore one of pi-ai's
 *   builtin providers — by default Anthropic `claude-haiku-5-5`, which
 *   needs `ANTHROPIC_API_KEY` — or whatever you pass as `model`, or
 *   `LLM_FALLBACK_PROVIDER` + `LLM_FALLBACK_MODEL` in the environment.
 */
import { Agent } from 'openloops/core'
import { inputGuards } from 'openloops/guardrails'
import { AgiLoop } from 'openloops/loops'
import { fetchUrlTool } from 'openloops/tools'
import { Actor, configure } from 'nanosaas/common'
import { buildDailyBriefingTool } from './tool'

export interface DailyBriefingAgentOptions {
    /** Owner of the chats this agent runs. Defaults to `daily-briefing-user`. */
    userId?: string
    /** Model for the agent, as `{ provider, model }`, e.g. `{ provider: 'openai', model: 'gpt-4o-mini' }`.
     *  When omitted, openloops falls back to `LLM_FALLBACK_PROVIDER`/`LLM_FALLBACK_MODEL`,
     *  then to Anthropic `claude-haiku-5-5`. */
    model?: { provider: string; model: string }
}

export interface DailyBriefingAgent {
    agent: Agent
    actor: Actor
}

/** The input guards every briefing agent runs: a message containing a card number or an email address never reaches the model. */
export const dailyBriefingGuards = [inputGuards.blockCard, inputGuards.blockEmail]

let configured = false

/** openloops reads its config from the environment through nanosaas; call once per process. Safe to call again — it is a no-op after the first call. */
export function configureOpenloops(): void {
    if (configured) return
    configure({ appName: 'openloops' })
    configured = true
}

/** Build the agent and the actor that owns its chats. Needs no database and no model key — those are only needed to run a turn. */
export function createDailyBriefingAgent(options: DailyBriefingAgentOptions = {}): DailyBriefingAgent {
    configureOpenloops()
    const actor = Actor.fromClaims({ userId: options.userId ?? 'daily-briefing-user' })
    const agent = new Agent({
        loop: new AgiLoop(),
        identity: { name: 'Brief', role: 'Daily briefing agent' },
        ...(options.model ? { fallbackModel: options.model } : {}),
    })
    agent.addTool(fetchUrlTool)
    agent.addTool(buildDailyBriefingTool)
    for (const guard of dailyBriefingGuards) agent.addGuard(guard)
    return { agent, actor }
}

/** Run one briefing turn: ask the agent for the daily briefing from these URLs, and return its final answer. */
export async function runDailyBriefing(
    { agent, actor }: DailyBriefingAgent,
    urls: string[],
    model?: { provider: string; model: string },
): Promise<string | undefined> {
    const result = await agent.run({
        input: {
            message:
                'Build my daily briefing from these sources, in plain language, ' +
                'with one short section per source:\n' +
                urls.map((url) => `- ${url}`).join('\n'),
        },
        ...(model ? { options: { modelProvider: model.provider, modelName: model.model } } : {}),
        actor,
    })
    if (result.error) throw new Error(result.error)
    return result.data?.lastAnswer
}

/**
 * Check whether a live agent run can work in this process.
 * Returns the missing pieces, if any: a MongoDB URI and a model key.
 * The offline demo (`npm run demo`) and the tests need neither.
 */
export function checkAgentRuntime(): { ok: boolean; missing: string[] } {
    const missing: string[] = []
    if (!process.env.OPENLOOPS_DB_URI) {
        missing.push('OPENLOOPS_DB_URI (MongoDB connection string — openloops persists chats and tool calls there)')
    }
    const hasModelKey =
        process.env.ANTHROPIC_API_KEY ??
        process.env.OPENAI_API_KEY ??
        process.env.GEMINI_API_KEY ??
        (process.env.LLM_FALLBACK_PROVIDER && process.env.LLM_FALLBACK_MODEL)
    if (!hasModelKey) {
        missing.push('a model key — ANTHROPIC_API_KEY by default, or OPENAI_API_KEY / GEMINI_API_KEY, or LLM_FALLBACK_PROVIDER + LLM_FALLBACK_MODEL')
    }
    return { ok: missing.length === 0, missing }
}
