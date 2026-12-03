export type Weekly = { percentUsed: number; resetsAt?: string }

declare module 'claude-code' {
  interface PluginState {
    'weekly-usage': { weekly: Weekly | null }
  }
}
