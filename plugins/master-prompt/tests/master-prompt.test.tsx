import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const SURFACES = ['terminal', 'desktop'] as const

const BAND = (surface: (typeof SURFACES)[number]) =>
  ({
    plugin: 'master-prompt',
    surface,
    component: 'AbovePrompt',
    props: {
      hasSurvey: false,
      isCollapsed: false,
      isWorking: false,
      maxRows: 10,
      bodyColumns: 100,
      scroll: { offset: 0, bodyRows: 9 },
      view: {},
    },
  }) as const

const USAGE = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }

/** Stands in for the engine: a prompt box, the session's figures, the model. */
function engine(on: On, draft: string, reply: string, canFork = true) {
  const seen = { box: draft, modelCalls: 0, asks: [] as string[], toasts: [] as string[] }
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      context: { tokens: 68000, window: 200000, percent: 34 },
      rateLimits: [{ kind: 'five_hour', percentUsed: 23.5 }],
      cost: { usd: 0.4213 },
    },
  }))
  on('prompt.read', () => ({ value: { text: seen.box, cursor: seen.box.length } }))
  on('prompt.fill', (_, e) => {
    seen.box = e.text
    return { isFilled: true, text: seen.box, cursor: seen.box.length }
  })
  on('model.fork', (_, e) => {
    if (!canFork) return { value: { isAnswered: false as const, reason: 'nothing-to-fork' as const } }
    seen.modelCalls += 1
    seen.asks.push(e.prompt)
    return {
      value: {
        isAnswered: true,
        text: reply,
        usage: USAGE,
      },
    }
  })
  on('model.complete', () => {
    seen.modelCalls += 1
    return { value: { isAnswered: true, text: reply, usage: USAGE } }
  })
  on('ui.toast', (_, e) => {
    seen.toasts.push(String(e.text))
    return { value: undefined }
  })
  return seen
}

for (const surface of SURFACES) {
  test(`${surface}: the bar shows Claude Code's numbers and makes no model call`, async ($, on) => {
    const seen = engine(on, 'fix the login bug', 'unused')
    await $.session.start({ cwd: '/', surface, isInteractive: true })

    const ui = await $.ui.mount(BAND(surface))
    const stats = await ui.find({ type: 'Text', text: /context/ })
    expect(stats?.text).toContain('claude-opus-5-5')
    expect(stats?.text).toContain('context 34%')
    expect(stats?.text).toContain('~$0.42 est.')
    expect(stats?.text).toContain('5h limit 23.5%')
    expect(await ui.find({ key: 'master' })).toBeDefined()
    expect(seen.modelCalls).toBe(0)
    await ui.unmount()
  })

  test(`${surface}: Master prompt rewrites the draft into the box, and Undo restores it`, async ($, on) => {
    const seen = engine(
      on,
      'fix the login bug',
      '```\nFix the login bug end to end, add a regression test, and verify it.\n```',
    )
    await $.session.start({ cwd: '/', surface, isInteractive: true })
    const ui = await $.ui.mount(BAND(surface))

    await ui.press({ key: 'master' })
    expect(seen.modelCalls).toBe(1)
    expect(seen.asks[0]).toContain('<draft>\nfix the login bug\n</draft>')
    // Put back in the box for review, not sent; wrapper fence stripped.
    expect(seen.box).toBe('Fix the login bug end to end, add a regression test, and verify it.')

    await ui.press({ key: 'undo' })
    expect(seen.box).toBe('fix the login bug')
    expect(await ui.find({ key: 'undo' })).toBeUndefined()
    await ui.unmount()
  })

  test(`${surface}: before the first message it falls back to a plain completion`, async ($, on) => {
    const seen = engine(on, 'add dark mode', 'Add a complete dark mode with tests.', false)
    await $.session.start({ cwd: '/', surface, isInteractive: true })
    const ui = await $.ui.mount(BAND(surface))

    await ui.press({ key: 'master' })
    expect(seen.modelCalls).toBe(1)
    expect(seen.box).toBe('Add a complete dark mode with tests.')
    await ui.unmount()
  })

  test(`${surface}: an empty draft calls no model`, async ($, on) => {
    const seen = engine(on, '   ', 'unused')
    await $.session.start({ cwd: '/', surface, isInteractive: true })
    const ui = await $.ui.mount(BAND(surface))

    await ui.press({ key: 'master' })
    expect(seen.modelCalls).toBe(0)
    expect(seen.box).toBe('   ')
    expect(seen.toasts[0]).toContain('Type a draft')
    await ui.unmount()
  })
}
