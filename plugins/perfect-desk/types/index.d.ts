export type Helper = { id: string; agentId?: string; since?: number; type: string; model?: string; task: string; tool?: string; done?: 'completed' | 'failed' | 'stopped' }
export type Moment = { kind: 'ship' | 'fail'; at: number }
export type Hud = { model?: string; face: string; name: string; mood: string; level: number; mode: string; ctx: number; five: number | null; fiveResetMin: number | null; done: number; total: number }
export type Job = { goal: string; tasks: { title: string; status: string }[] }

declare module 'claude-code' {
  interface PluginState {
    'perfect-desk': {
      helpers: Shaped<Helper[]>
      mainTool: Shaped<string>
      moment: Shaped<Moment | null>
      job: Shaped<Job>
      hud: Shaped<Hud | null>
    }
  }
}
