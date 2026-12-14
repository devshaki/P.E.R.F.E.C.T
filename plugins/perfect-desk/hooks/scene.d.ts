export type SceneHelper = { type: string; model?: string; tool?: string; task?: string }
export type SceneState = {
  world: 'classroom' | 'pitcrew' | string
  name?: string
  accent?: string
  mainModel?: string
  lead?: string
  helpers?: SceneHelper[]
  budget?: string
  ctx?: number
  moment?: { kind: 'ship' | 'fail'; at: number } | null
  job?: { goal?: string; tasks?: SceneTask[] } | null
  edits?: number
}
export declare const WORLDS: Record<string, { title: string }>
export declare function renderScene(s: SceneState): string
export declare function modelColor(model?: string): string
export declare function roleOf(type?: string): string
export type SceneTask = { title: string; status: string }
export type PlanInput = { items?: { content?: string; status?: string }[]; advance?: boolean; done?: number[]; start?: number }
export declare function applyPlan(tasks: SceneTask[], input: PlanInput): SceneTask[]
export declare function jobSummary(job?: { goal?: string; tasks?: SceneTask[] } | null): { goal: string; total: number; done: number; current: string; pct: number }
