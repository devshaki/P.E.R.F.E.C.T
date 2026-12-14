import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import type { Helper, Job, Moment } from '../types'
import { makeColors } from './make-colors.js'
import { jobSummary, renderScene, WORLDS } from './scene.js'

const PANE = 'perfect-world'
const LOOK_KEY = 'perfect-desk.look'
const WORLD_KEY = 'perfect-desk.world'

const helpers = atom({ plugin: 'perfect-desk', key: 'helpers' } as const, [] as Helper[], { shape: 'helpers-1' })
const mainTool = atom({ plugin: 'perfect-desk', key: 'mainTool' } as const, '', { shape: 'main-1' })
const moment = atom({ plugin: 'perfect-desk', key: 'moment' } as const, null as Moment | null, { shape: 'moment-1' })
const job = atom({ plugin: 'perfect-desk', key: 'job' } as const, { goal: '', tasks: [] } as Job, { shape: 'job-1' })

// ---------- looks: the app-wide twin of each terminal theme ----------
type Anchors = { s0: string; s1: string; s2: string; s3: string; t1: string; t2: string; t3: string }
type LookSpec = { label: string; accent: string; danger: string; success: string; warning: string; pro: string; dark?: Anchors; light?: Anchors }

const LAUNCH: LookSpec = {
  label: 'Launch', accent: '#ff5a00', danger: '#e5484d', success: '#3fbf6f', warning: '#f0b429', pro: '#b08cff',
  dark: { s0: '#141413', s1: '#191917', s2: '#1f1f1d', s3: '#262624', t1: '#ece9e2', t2: '#c8c4ba', t3: '#a29e95' },
}
const LOOKS: Record<string, LookSpec> = {
  launch: LAUNCH,
  panther: { label: 'Panther', accent: '#2dd4bf', danger: '#f87171', success: '#4ade80', warning: '#facc15', pro: '#a78bfa',
    dark: { s0: '#0f1615', s1: '#141d1c', s2: '#1a2423', s3: '#202b2a', t1: '#dde6e4', t2: '#b9c6c3', t3: '#93a3a0' } },
  neon: { label: 'Midnight Neon', accent: '#c084fc', danger: '#ff4d8d', success: '#34f5c5', warning: '#ffd166', pro: '#22d3ee',
    dark: { s0: '#0d0a1a', s1: '#130f24', s2: '#19142e', s3: '#1f1938', t1: '#e9e4ff', t2: '#c5bde6', t3: '#a198c4' } },
  desert: { label: 'Desert', accent: '#b4532a', danger: '#b42318', success: '#4d7c32', warning: '#b7791f', pro: '#6d4aa8',
    light: { s0: '#efe4d2', s1: '#f3ebdd', s2: '#f8f2e8', s3: '#f8f2e8', t1: '#3b2f25', t2: '#5c4a3a', t3: '#6f5d4b' } },
  paper: { label: 'Paper', accent: '#1d4ed8', danger: '#cf222e', success: '#1a7f37', warning: '#9a6700', pro: '#8250df',
    light: { s0: '#eef1f4', s1: '#f6f8fa', s2: '#ffffff', s3: '#ffffff', t1: '#1f2328', t2: '#424a53', t3: '#57606a' } },
  mono: { label: 'Mono Pro', accent: '#e5e5e5', danger: '#f5f5f5', success: '#d4d4d4', warning: '#d4d4d4', pro: '#a3a3a3',
    dark: { s0: '#111111', s1: '#171717', s2: '#1c1c1c', s3: '#222222', t1: '#ededed', t2: '#c4c4c4', t3: '#9e9e9e' } },
}

function anchors(a: Anchors, withS3: boolean) {
  return {
    gray: {
      anchors: {
        'surface-0': a.s0, 'surface-1': a.s1, 'surface-2': a.s2, ...(withS3 ? { 'surface-3': a.s3 } : {}),
        'text-primary': a.t1, 'text-secondary': a.t2, 'text-muted': a.t3,
      },
    },
  }
}

function lookArgs(name: string): { args: ThemeSetArgs; problem?: string } {
  const spec = LOOKS[name] ?? LAUNCH
  const { theme, problems } = makeColors({
    label: spec.label,
    roles: { accent: spec.accent, danger: spec.danger, success: spec.success, warning: spec.warning, pro: spec.pro },
    ...(spec.dark ? { dark: anchors(spec.dark, true), only: 'dark' as const } : {}),
    ...(spec.light ? { light: anchors(spec.light, false), only: 'light' as const } : {}),
  })
  return { args: { colors: theme }, problem: problems.find((line) => line.startsWith("Desktop won't paint")) }
}

const asString = (value: unknown, fallback: string) => (typeof value === 'string' ? value : fallback)
const field = (e: object, name: string): unknown => (e as Record<string, unknown>)[name]

/** Mirror Claude's own task list (TodoWrite / TaskCreate / TaskUpdate) as job progress. */
async function trackTasks($: EngineInterface, e: object) {
  const tool = field(e, 'tool')
  const todos = field(e, 'todos')
  await update($, job, (j) => {
    if (tool === 'TodoWrite' && Array.isArray(todos)) {
      return { ...j, tasks: todos.map((t: { content?: string; status?: string }) => ({ title: String(t.content ?? '').slice(0, 70), status: t.status ?? 'pending' })) }
    }
    if (tool === 'TaskCreate') {
      return { ...j, tasks: [...j.tasks, { title: asString(field(e, 'subject'), 'task').slice(0, 70), status: 'pending' }] }
    }
    const index = Number(field(e, 'taskId')) - 1
    const status = field(e, 'status')
    if (tool === 'TaskUpdate' && j.tasks[index] && typeof status === 'string') {
      return { ...j, tasks: j.tasks.map((t, i) => (i === index ? { ...t, status } : t)).filter((t) => t.status !== 'deleted') }
    }
    return j
  })
}

// ---------- hooks ----------
export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'world', description: 'Open the live World pane: classroom or pitcrew' })
    await $.command.register({ name: 'look', description: 'App look: launch, panther, neon, desert, paper or mono' })
    const { args, problem } = lookArgs(asString(await $.store.get(LOOK_KEY), 'launch'))
    if (problem) $.ui.toast(problem)
    await $.theme.set(args)
    return next(e)
  })

  on('command.run', { command: 'look' }, async ($, e) => {
    const name = e.args.trim()
    if (!LOOKS[name]) return { text: `Looks: ${Object.keys(LOOKS).join(', ')}` }
    await $.store.set(LOOK_KEY, name)
    const set = await $.theme.set(lookArgs(name).args)
    return { text: set.isDrawn ? `Look → ${LOOKS[name]?.label ?? name}` : `Saved. ${set.reason}` }
  })

  on('command.run', { command: 'world' }, async ($, e) => {
    const kind = e.args.trim()
    if (kind && WORLDS[kind]) await $.store.set(WORLD_KEY, kind)
    const placed = await $.ui.open({ id: PANE, title: 'World' })
    return { text: placed.isPlaced ? 'World pane open.' : 'This surface draws no panes; in a terminal run `perfect world`.' }
  })

  on('prompt.submit', async ($, e, next) => {
    const text = asString(field(e, 'text'), '').trim().split('\n')[0] ?? ''
    if (text.length >= 25 && !text.startsWith('/')) {
      await update($, job, (j) => ({ goal: text.slice(0, 90), tasks: j.tasks.some((t) => t.status !== 'completed') ? j.tasks : [] }))
    }
    return next(e)
  })

  on('agent.spawn', async ($, e, next) => {
    const result = await next(e)
    await update($, helpers, (list) =>
      [...list, { id: e.tool_use_id || `${Date.now()}`, type: e.subagentType, model: e.model, task: e.description }].slice(-30),
    )
    return result
  })

  on('agent.report', async ($, e, next) => {
    await update($, helpers, (list) => {
      const i = list.findIndex((h) => !h.done && h.type === e.subagentType)
      return i === -1 ? list : list.map((h, j) => (j === i ? { ...h, done: e.status, tool: undefined } : h))
    })
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const file = field(e, 'file_path')
    const command = field(e, 'command')
    const target = typeof file === 'string' ? file.split('/').pop() : typeof command === 'string' ? command.slice(0, 24) : ''
    const label = `${e.tool}${target ? ` · ${target}` : ''}`

    if (e.tool === 'TodoWrite' || e.tool === 'TaskCreate' || e.tool === 'TaskUpdate') await trackTasks($, e)
    if (!e.agentId) await update($, mainTool, () => label)
    const ran = await next(e)
    if (!e.agentId) await update($, mainTool, () => '')
    if (e.tool === 'Bash' && typeof command === 'string' && /\bgit (commit|push)\b/.test(command)) {
      await update($, moment, () => ({ kind: 'ship', at: Date.now() }))
    }
    return ran
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const elements = $.ui.resolve(e)
    const { Box, Text } = elements
    const active = (await read($, helpers)).filter((h) => !h.done)
    const lead = await read($, mainTool)
    const m = await read($, moment)
    const j = await read($, job)
    const kind = asString(await $.store.get(WORLD_KEY), 'classroom')
    const summary = jobSummary(j)
    const status = summary.total
      ? `${summary.done}/${summary.total} steps · now: ${summary.current || 'final checks'}`
      : active.length ? `${active.length} helper(s) working` : 'Quiet. Give Claude a task and watch.'
    if (!('Svg' in elements)) return <Text>{status}</Text>
    const { Svg } = elements
    return (
      <Box flexDirection="column" gap={1}>
        <Svg source={renderScene({ world: kind, lead, helpers: active, moment: m, job: j, mainModel: 'opus' })} alt={`${kind}: ${status}`} isInteractive />
        <Text dimColor>{status}</Text>
      </Box>
    )
  })
}
