import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import type { Helper, Hud, Job, Moment } from '../types'
import { makeColors } from './make-colors.js'
import { applyPlan, jobSummary, renderScene, WORLDS } from './scene.js'
import type { PlanInput } from './scene.js'

const PANE = 'perfect-world'
const PLAN_TOOL = 'mcp__ccd_turn__update_plan'
const CELL_PX = { w: 7.5, h: 17 }
const LOOK_KEY = 'perfect-desk.look'
const WORLD_KEY = 'perfect-desk.world'

const helpers = atom({ plugin: 'perfect-desk', key: 'helpers' } as const, [] as Helper[], { shape: 'helpers-1' })
const mainTool = atom({ plugin: 'perfect-desk', key: 'mainTool' } as const, '', { shape: 'main-1' })
const moment = atom({ plugin: 'perfect-desk', key: 'moment' } as const, null as Moment | null, { shape: 'moment-1' })
const hud = atom({ plugin: 'perfect-desk', key: 'hud' } as const, null as Hud | null, { shape: 'hud-1' })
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

/** Mirror Claude's own task list (TodoWrite / TaskCreate / TaskUpdate, or the desktop app's update_plan) as job progress. */
async function trackTasks($: EngineInterface, e: object) {
  const tool = field(e, 'tool')
  const todos = field(e, 'todos')
  await update($, job, (j) => {
    if (tool === PLAN_TOOL) return { ...j, tasks: applyPlan(j.tasks, e as PlanInput) }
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

// ---------- status row: the desktop twin of the terminal status line ----------
// The terminal status line never runs in the desktop app, so this mod forwards the live
// usage readings to ~/.claude/perfect/limits.json; the perfect plugin's prompt hook turns
// them into the dynamic budget level. Files are the same ones the terminal side uses.
const LEVELS = [['🔴', 'Critical'], ['🟠', 'Tight'], ['🟡', 'Careful'], ['🟢', 'Steady'], ['🔵', 'Good'], ['🟣', 'Plenty']] as const
const FACES: Record<string, string> = {
  hello: '(◕ᴗ◕)', idle: '(•ᴗ•)', thinking: '(ò_ó)', working: '(•̀ᴗ•́)', asking: '(°o°)', proud: '(^ᴗ^)',
  celebrating: '(★▽★)', grumpy: '(ಠ_ಠ)', oops: '(×_×)', sweating: '(°﹏°)', tidying: '(¬‿¬)', sleeping: '(-ω-)', hyped: '(✧▽✧)',
}

async function stateDir($: EngineInterface) {
  const home = (await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE')) ?? ''
  const base = (await $.env.get('CLAUDE_CONFIG_DIR')) ?? `${home}/.claude`
  return `${base}/perfect`
}

async function readFileJson($: EngineInterface, path: string): Promise<Record<string, unknown>> {
  try {
    return JSON.parse(await $.fs.read(path)) as Record<string, unknown>
  } catch {
    return {}
  }
}

const num = (v: unknown) => (typeof v === 'number' ? v : null)

async function refreshHud($: EngineInterface, usage?: { ctx?: number; five?: number | null; fiveResetMin?: number | null }) {
  const dir = await stateDir($)
  const state = await readFileJson($, `${dir}/state.json`)
  const cfg = await readFileJson($, `${dir}/config.json`)
  const bud = await readFileJson($, `${dir}/buddy.json`)
  // This chat's own task list: state.json's job is shared by every open chat.
  const { tasks } = await read($, job)
  const prev = await read($, hud)
  const ctx = usage?.ctx ?? prev?.ctx ?? 0
  const age = Date.now() - (num(state.moodAt) ?? 0)
  let mood = typeof state.mood === 'string' ? state.mood : 'idle'
  if (!['celebrating', 'grumpy', 'oops', 'proud', 'hello', 'asking'].includes(mood) || age > 45e3) {
    mood = ctx >= 70 ? 'sweating' : state.busy ? 'working' : mood === 'asking' ? 'asking' : 'idle'
  }
  await update($, hud, () => ({
    model: prev?.model,
    face: FACES[mood] ?? FACES.idle ?? '(•ᴗ•)',
    name: typeof bud.name === 'string' ? bud.name : 'Nova',
    mood,
    level: num(cfg.level) ?? 3,
    mode: typeof cfg.mode === 'string' ? cfg.mode : 'dynamic',
    ctx,
    five: usage?.five !== undefined ? usage.five : prev?.five ?? null,
    fiveResetMin: usage?.fiveResetMin !== undefined ? usage.fiveResetMin : prev?.fiveResetMin ?? null,
    done: tasks.filter((t) => t.status === 'completed').length,
    total: tasks.length,
  }))
}

const fmtMin = (m: number) => {
  const total = Math.round(m)
  return total >= 60 ? `${Math.floor(total / 60)}h ${total % 60}m` : `${total}m`
}
const MODEL_NAME = /opus|sonnet|haiku|fable/i
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const
const MANUAL_LABELS: Record<string, string> = { eco: 'Eco', balanced: 'Balanced', max: 'Max' }

// ---------- hooks ----------
export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    // Paint the saved look first: anything awaited before it shows the default theme for a moment.
    const { args, problem } = lookArgs(asString(await $.store.get(LOOK_KEY), 'launch'))
    await $.theme.set(args)
    if (problem) $.ui.toast(problem)
    await $.command.register({ name: 'world', description: 'Open the live World pane: classroom or pitcrew' })
    await $.command.register({ name: 'look', description: 'App look: launch, panther, neon, desert, paper or mono' })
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
    const placed = await $.ui.open({ id: PANE, title: 'World', placement: 'full' })
    return { text: placed.isPlaced ? 'World pane open.' : 'This surface draws no panes; in a terminal run `perfect world`.' }
  })

  on('session.measure', async ($, e, next) => {
    const limits: Record<string, { used_percentage: number; resets_at?: string }> = {}
    for (const r of e.rateLimits) limits[r.kind] = { used_percentage: r.percentUsed, resets_at: r.resetsAt }
    if (e.rateLimits.length) {
      await $.fs.write(`${await stateDir($)}/limits.json`, JSON.stringify({ at: Date.now(), rate_limits: limits }))
    }
    const five = e.rateLimits.find((r) => r.kind === 'five_hour')
    const fiveResetMin = five?.resetsAt ? Math.max(0, (Date.parse(five.resetsAt) - Date.now()) / 60e3) : null
    const pct = e.context.percent
    await refreshHud($, { ctx: typeof pct === 'number' ? Math.round(pct) : undefined, five: five ? Math.round(five.percentUsed) : null, fiveResetMin })
    return next(e)
  })

  // Dynamic mode: settings.json only reaches new chats, so steer this chat's own requests
  // to the level's main model and effort. Subagents keep the model their definition names.
  on('turn.step', async function* ($, e, next) {
    if (e.agentId !== undefined) return yield* next(e)
    const cfg = await readFileJson($, `${await stateDir($)}/config.json`)
    let step = e
    if (cfg.mode === 'dynamic' && typeof cfg.mainModel === 'string') {
      // opusplan is a session setting, not a model a single request can name: outside plan mode it means Sonnet.
      const model = cfg.mainModel === 'opusplan' ? 'sonnet' : cfg.mainModel
      const effort = EFFORTS.find((x) => x === cfg.mainEffort)
      step = { ...e, model, ...(effort && e.effort !== undefined ? { effort } : {}) }
    }
    // The picker shows the chat's own setting, so the status row says which model really answers.
    const name = MODEL_NAME.exec(step.model)?.[0]
    const shown = name ? name[0]?.toUpperCase() + name.slice(1).toLowerCase() : step.model
    const prev = await read($, hud)
    if (prev && prev.model !== shown) await update($, hud, (cur) => (cur ? { ...cur, model: shown } : cur))
    return yield* next(step)
  })

  on('turn.complete', async ($, e, next) => {
    await refreshHud($)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const hd = await read($, hud)
    if (!hd || e.props.hasSurvey || e.props.isCollapsed) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const [icon, levelName] = LEVELS[hd.level] ?? LEVELS[3]
    const parts = [
      `${icon} ${hd.mode === 'dynamic' ? `${levelName} budget` : MANUAL_LABELS[hd.mode] ?? hd.mode}`,
      ...(hd.model ? [`${hd.model} answering`] : []),
      `Context ${hd.ctx}%`,
      ...(hd.five !== null ? [`5-hour limit ${hd.five}%${hd.fiveResetMin !== null ? `, resets in ${fmtMin(hd.fiveResetMin)}` : ''}`] : []),
      ...(hd.total ? [`${hd.done} of ${hd.total} steps done`] : []),
    ]
    return (
      <Box>
        <Text color={hd.mood === 'grumpy' || hd.mood === 'oops' ? 'red' : hd.mood === 'celebrating' ? 'green' : undefined}>{`${hd.face} ${hd.name} `}</Text>
        <Text dimColor>{parts.join('  ·  ')}</Text>
      </Box>
    )
  })

  on('prompt.submit', async ($, e, next) => {
    await refreshHud($)
    const text = asString(field(e, 'text'), '').trim().split('\n')[0] ?? ''
    if (text.length >= 25 && !text.startsWith('/')) {
      await update($, job, (j) => ({ goal: text.slice(0, 90), tasks: j.tasks.some((t) => t.status !== 'completed') ? j.tasks : [] }))
    }
    return next(e)
  })

  on('agent.spawn', async ($, e, next) => {
    const result = await next(e)
    await update($, helpers, (list) =>
      [...list, { id: e.tool_use_id || `${Date.now()}`, agentId: result.agentId, since: Date.now(), type: e.subagentType, model: result.model ?? e.model, task: e.description }].slice(-30),
    )
    return result
  })

  on('agent.report', async ($, e, next) => {
    await update($, helpers, (list) => {
      const byId = list.findIndex((h) => !h.done && h.agentId === e.agentId)
      const i = byId !== -1 ? byId : list.findIndex((h) => !h.done && h.type === e.subagentType)
      return i === -1 ? list : list.map((h, j) => (j === i ? { ...h, done: e.status, tool: undefined } : h))
    })
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const file = field(e, 'file_path')
    const command = field(e, 'command')
    const target = typeof file === 'string' ? file.split('/').pop() : typeof command === 'string' ? command.slice(0, 24) : ''
    const label = `${e.tool}${target ? ` · ${target}` : ''}`

    if (['TodoWrite', 'TaskCreate', 'TaskUpdate', PLAN_TOOL].includes(e.tool)) await trackTasks($, e)
    if (!e.agentId) await update($, mainTool, () => label)
    else await update($, helpers, (list) => list.map((h) => (h.agentId === e.agentId && !h.done ? { ...h, tool: label.replace(' · ', ' ') } : h)))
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
    if (e.props.placement === 'widget') {
      return <Text>{`${summary.done}/${summary.total} steps · ${active.length} helper${active.length === 1 ? '' : 's'} working`}</Text>
    }
    if (!('Svg' in elements)) return <Text>{status}</Text>
    const { Svg } = elements
    const source = renderScene({ world: kind, lead, helpers: active, moment: m, job: j, mainModel: 'opus' })
    const scene = <Svg source={source} alt={`${kind}: ${status}`} isInteractive />
    if (e.props.placement !== 'full') {
      return (
        <Box flexDirection="column" gap={1}>
          {scene}
          <Text dimColor>{status}</Text>
        </Box>
      )
    }
    const mark: Record<string, string> = { completed: '✓', in_progress: '▶' }
    const mins = (since?: number) => (since ? `${Math.max(0, Math.round((Date.now() - since) / 60e3))}m` : '')
    // The desktop sizes panes in cells of its code font (~7.5 × 17 px): fill the width,
    // keeping a third of the height for the panels below.
    const width = Math.round(Math.min(e.props.bodyColumns * CELL_PX.w, (e.props.scroll.bodyRows * CELL_PX.h * 2) / 3 * (16 / 9)))
    return (
      <Box flexDirection="column" gap={1} padding={1} alignItems="center">
        <Svg source={source} alt={`${kind}: ${status}`} width={width} height={Math.round((width * 9) / 16)} isInteractive />
        <Box flexDirection="row" gap={6} width={Math.round(width / CELL_PX.w)}>
          <Box flexDirection="column" flexGrow={1}>
            <Text bold>{summary.total ? `Steps  ${summary.done} of ${summary.total}` : 'Steps'}</Text>
            {j.tasks.length ? j.tasks.map((t) => <Text dimColor={t.status === 'completed'}>{`${mark[t.status] ?? '○'} ${t.title}`}</Text>) : <Text dimColor>No task list yet.</Text>}
          </Box>
          <Box flexDirection="column" flexGrow={1}>
            <Text bold>{`Helpers  ${active.length} working`}</Text>
            <Text>{`Lead · opus · ${lead || 'thinking'}`}</Text>
            {active.map((helper) => (
              <Box flexDirection="column">
                <Text>{`● ${helper.type} · ${helper.model ?? ''} · ${helper.tool ?? 'starting'} · ${mins(helper.since)}`}</Text>
                <Text dimColor>{`   ${helper.task}`}</Text>
              </Box>
            ))}
          </Box>
        </Box>
      </Box>
    )
  })
}
