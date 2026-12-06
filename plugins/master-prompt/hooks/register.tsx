import { atom, read, update } from 'claude-code'
import type { EngineInterface, ModelCompleteResult, Register } from 'claude-code'

import type { Phase, Stats } from '../types'


const stats = atom({ plugin: 'master-prompt', key: 'stats' } as const, null)
const phase = atom({ plugin: 'master-prompt', key: 'phase' } as const, 'idle')
const original = atom({ plugin: 'master-prompt', key: 'original' } as const, null)

/** What the model is told to do with the draft. */
export const INSTRUCTIONS = `You are rewriting a draft prompt that a developer is about to send to Claude Code, an agentic coding assistant working in their project.

Rewrite the draft into a stronger, more ambitious prompt:
- Keep the developer's intent, scope and every concrete detail (names, paths, numbers, quoted text). Never invent facts about their code.
- State the goal and why it matters, then what "done" looks like as checkable outcomes.
- Raise the bar: ask for the complete, polished version rather than the minimum, including edge cases, error handling, tests and verification where they fit.
- Add constraints and context the draft implies but leaves unsaid, and ask Claude to say what it could not verify.
- Write in the developer's voice, second person to Claude, plain and direct. Use a short list only where it helps.

Reply with the rewritten prompt ONLY: no preamble, no explanation, no quotes or code fences around it.`

export function buildAsk(draft: string): string {
  return `${INSTRUCTIONS}\n\n<draft>\n${draft}\n</draft>`
}

/** Strips wrappers a model sometimes adds despite being told not to. */
export function cleanReply(text: string): string {
  let t = text.trim()
  const fence = /^```[a-zA-Z]*\n([\s\S]*?)\n```$/.exec(t)
  if (fence?.[1] !== undefined) t = fence[1].trim()
  const tag = /^<(?:draft|prompt|rewritten_prompt)>\n?([\s\S]*?)\n?<\/(?:draft|prompt|rewritten_prompt)>$/.exec(t)
  if (tag?.[1] !== undefined) t = tag[1].trim()
  t = t.replace(/^(?:here(?:'s| is) (?:the |a |your )?(?:rewritten|stronger|improved) prompt:?\s*\n+)/i, '')
  return t.trim()
}

export function formatStats(s: Stats): string {
  const parts = [s.model]
  if (s.contextPercent !== null) parts.push(`context ${s.contextPercent}%`)
  if (s.costUsd !== null) parts.push(`~$${s.costUsd.toFixed(2)} est.`)
  if (s.fiveHourPercent !== null) parts.push(`5h limit ${s.fiveHourPercent}%`)
  return parts.join(' · ')
}

/** Reads Claude Code's own figures. No model call: usage() without a breakdown is free. */
async function refresh($: EngineInterface): Promise<void> {
  const [usage, model] = await Promise.all([$.session.usage(), $.session.model()])
  const fiveHour = usage.rateLimits.find(r => r.kind === 'five_hour')
  const next: Stats = {
    model,
    contextPercent: usage.context.percent ?? null,
    costUsd: usage.cost?.usd ?? null,
    fiveHourPercent: fiveHour?.percentUsed ?? null,
  }
  await update($, stats, () => next)
}

let stop: AbortController | null = null

async function rewrite($: EngineInterface, signal: AbortSignal): Promise<ModelCompleteResult> {
  const { text: draft } = await $.prompt.read()
  const ask = buildAsk(draft)
  // A fork reads the conversation so far, so the rewrite knows the project;
  // before the first request there is nothing to fork, so fall back.
  const forked = await $.model.fork({ prompt: ask, effort: 'medium' }, { signal })
  if (forked.isAnswered || forked.reason !== 'nothing-to-fork') return forked
  return $.model.complete(
    { model: await $.session.model(), prompt: ask, maxTokens: 4096 },
    { signal },
  )
}

async function master($: EngineInterface): Promise<void> {
  if ((await read($, phase)) === 'rewriting') return
  const { text: draft } = await $.prompt.read()
  if (draft.trim() === '') {
    $.ui.toast('Type a draft in the prompt box first, then press Master prompt.')
    return
  }

  stop = new AbortController()
  await update($, phase, (): Phase => 'rewriting')
  try {
    const r = await rewrite($, stop.signal)
    if (!r.isAnswered) {
      if (r.reason !== 'aborted') $.ui.toast(`Master prompt failed: ${r.reason}`)
      return
    }
    const better = cleanReply(r.text)
    if (better === '') {
      $.ui.toast('Master prompt got an empty reply; your draft is unchanged.')
      return
    }
    // Don't clobber edits the person made while the rewrite ran.
    const now = await $.prompt.read()
    if (now.text !== draft) {
      $.ui.toast('Your draft changed while rewriting, so it was left as you typed it.')
      return
    }
    const filled = await $.prompt.fill({ text: better, mode: 'replace' })
    if (!filled.isFilled) {
      $.ui.toast('Could not put the rewrite in the prompt box (a dialog may be open).')
      return
    }
    await update($, original, () => draft)
  } finally {
    stop = null
    await update($, phase, (): Phase => 'idle')
    await refresh($)
  }
}

async function undo($: EngineInterface): Promise<void> {
  const before = await read($, original)
  if (before === null) return
  await $.prompt.fill({ text: before, mode: 'replace' })
  await update($, original, () => null)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const r = await next(e)
    await update($, phase, (): Phase => 'idle')
    await refresh($)
    return r
  })

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    await refresh($)
    return r
  })

  // Once the person sends, the rewrite is theirs: drop the Undo.
  on('prompt.submit', async ($, e, next) => {
    await update($, original, () => null)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)

    const { Box, Button, Text } = $.ui.resolve(e)
    const s = await read($, stats)
    const busy = (await read($, phase)) === 'rewriting'
    const canUndo = (await read($, original)) !== null

    return (
      <Box flexDirection="row" gap={1}>
        {busy ? (
          <Button key="cancel" label="Cancel" hotkey="c" onPress={() => stop?.abort()} />
        ) : (
          <Button key="master" label="Master prompt" hotkey="m" onPress={() => master($)} />
        )}
        {canUndo && !busy ? (
          <Button key="undo" label="Undo" hotkey="u" onPress={() => undo($)} />
        ) : null}
        <Text dimColor>
          {busy ? 'Rewriting your draft… ' : ''}
          {s === null ? '' : formatStats(s)}
        </Text>
      </Box>
    )
  })
}
