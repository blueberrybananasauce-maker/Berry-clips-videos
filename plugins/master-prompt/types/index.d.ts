export type Stats = {
  model: string
  contextPercent: number | null
  costUsd: number | null
  fiveHourPercent: number | null
}

export type Phase = 'idle' | 'rewriting'

declare module 'claude-code' {
  interface PluginState {
    'master-prompt': {
      stats: Stats | null
      phase: Phase
      /** The draft as it stood before the last rewrite, for Undo. */
      original: string | null
    }
  }
}
