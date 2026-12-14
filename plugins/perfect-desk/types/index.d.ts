export type Helper = { id: string; type: string; model?: string; task: string; tool?: string; done?: 'completed' | 'failed' | 'stopped' }
export type Moment = { kind: 'ship' | 'fail'; at: number }
export type Job = { goal: string; tasks: { title: string; status: string }[] }

declare module 'claude-code' {
  interface PluginState {
    'perfect-desk': {
      helpers: Shaped<Helper[]>
      mainTool: Shaped<string>
      moment: Shaped<Moment | null>
      job: Shaped<Job>
    }
  }
}
