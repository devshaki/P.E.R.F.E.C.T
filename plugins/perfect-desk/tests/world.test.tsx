import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'perfect-desk',
  component: 'Pane',
  requestId: 'perfect-world',
  props: { title: 'World', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} },
} as const

test('the World pane shows job progress from the task list', async ($, on) => {
  on('command.register', () => ({ value: { command: 'world' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('theme.set', () => ({ value: { isDrawn: false, reason: 'test' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  on('store.get', () => ({ value: undefined }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'TaskCreate', subject: 'Add DTO', description: 'x' })
  await $.tool.call({ tool: 'TaskCreate', subject: 'Wire UI', description: 'y' })
  await $.tool.call({ tool: 'TaskUpdate', taskId: '1', status: 'completed' })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const line = await ui.find({ type: 'Text', text: /steps/ })
  expect(line?.text).toBe('1/2 steps · now: Wire UI')
  await ui.unmount()

  const terminal = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await terminal.find({ type: 'Text', text: /steps/ }))?.text).toBe('1/2 steps · now: Wire UI')
  await terminal.unmount()
})

test('the World pane follows the desktop app task list (update_plan)', async ($, on) => {
  on('command.register', () => ({ value: { command: 'world' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('theme.set', () => ({ value: { isDrawn: false, reason: 'test' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  on('store.get', () => ({ value: undefined }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({
    tool: 'mcp__ccd_turn__update_plan',
    items: [
      { content: 'Read the map', status: 'in_progress' },
      { content: 'Fix the bug', status: 'pending' },
      { content: 'Run tests', status: 'pending' },
    ],
  })
  await $.tool.call({ tool: 'mcp__ccd_turn__update_plan', advance: true })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /steps/ }))?.text).toBe('1/3 steps · now: Fix the bug')
  await ui.unmount()
})

test('the status row above the prompt shows buddy, budget, context, 5h window and job', async ($, on) => {
  const files: Record<string, string> = {
    '/home/me/.claude/perfect/state.json': JSON.stringify({ mood: 'idle', job: { tasks: [{ status: 'pending' }, { status: 'pending' }, { status: 'pending' }] } }), // another chat's list
    '/home/me/.claude/perfect/config.json': JSON.stringify({ mode: 'dynamic', level: 5 }),
    '/home/me/.claude/perfect/buddy.json': JSON.stringify({ name: 'Shaki' }),
  }
  on('env.get', (_, e) => ({ value: e.name === 'HOME' ? '/home/me' : undefined }))
  on('fs.read', (_, e) => {
    const text = files[e.path]
    return text === undefined ? { deny: 'missing' } : { value: text }
  })
  on('fs.write', (_, e) => {
    if ('text' in e) files[e.path] = e.text
    return { value: undefined }
  })
  on('turn.step', async function* (_, e) {
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null }
  })
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('tool.call', () => ({ result: {} }))
  await $.tool.call({ tool: 'mcp__ccd_turn__update_plan', items: [{ content: 'Plan', status: 'in_progress' }, { content: 'Build', status: 'pending' }] })
  await $.tool.call({ tool: 'mcp__ccd_turn__update_plan', advance: true })
  const resetsAt = new Date(Date.now() + 30 * 60e3).toISOString()
  await $.session.measure({
    context: { window: 200000, percent: 42 },
    rateLimits: [{ kind: 'five_hour', percentUsed: 30, resetsAt }],
    changed: ['context', 'rateLimits'],
  })
  expect(JSON.parse(files['/home/me/.claude/perfect/limits.json'] ?? '{}').rate_limits.five_hour.used_percentage).toBe(30)
  const stream = $.turn.step({ turnId: 't1', index: 0, model: 'claude-sonnet-5-5', messageCount: 1 })
  while (!(await stream.next()).done);

  const ui = await $.ui.mount({ plugin: 'perfect-desk', component: 'AbovePrompt', surface: 'desktop', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 3, bodyColumns: 80, scroll: { offset: 0, bodyRows: 3 }, view: {} } })
  const row = await ui.find({ type: 'Text', text: /Context/ })
  expect(row?.text).toBe('🟣 Plenty budget  ·  Sonnet answering  ·  Context 42%  ·  5-hour limit 30%, resets in 30m  ·  1 of 2 steps done')
  expect((await ui.find({ type: 'Text', text: /Shaki/ }))?.text).toContain('(•ᴗ•) Shaki')
  await ui.unmount()
})

test('the World dashboard opens full-window with steps and what each helper is doing now', async ($, on) => {
  let opened: unknown
  on('command.register', () => ({ value: { command: 'world' } }))
  on('ui.open', (_, e) => {
    opened = e
    return { value: { isPlaced: true } }
  })
  on('theme.set', () => ({ value: { isDrawn: false, reason: 'test' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  on('agent.spawn', () => ({ model: 'sonnet', agentId: 'b1' }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run({ command: 'world', args: 'pitcrew', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } })
  expect((opened as { placement?: string }).placement).toBe('full')

  await $.tool.call({ tool: 'mcp__ccd_turn__update_plan', items: [{ content: 'Plan', status: 'completed' }, { content: 'Graph view', status: 'in_progress' }] })
  await $.agent.spawn({ tool_use_id: 't1', prompt: 'x', description: 'Commit graph lanes', subagentType: 'p-builder', model: 'sonnet', provider: { plugin: 'core', tier: 'core' }, parentModel: 'opus', background: true, fork: false })
  await $.tool.call({ tool: 'Edit', agentId: 'b1', file_path: '/src/graph.tsx', old_string: 'a', new_string: 'b' })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, placement: 'full', bodyColumns: 240, scroll: { offset: 0, bodyRows: 70 } } })
  const svg = (await ui.find({ type: 'Svg' })) as { props?: { width?: number; height?: number } } | undefined
  expect(svg?.props?.width ?? 0).toBeGreaterThan(1200)
  expect((await ui.find({ type: 'Text', text: /✓ Plan/ }))?.text).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /▶ Graph view/ }))?.text).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /p-builder/ }))?.text).toContain('Edit graph.tsx')
  await ui.unmount()

  const glance = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, placement: 'widget' } })
  expect((await glance.find({ type: 'Text', text: /steps/ }))?.text).toBe('1/2 steps · 1 helper working')
  await glance.unmount()
})

test('dynamic mode steers this chat to the level model, and leaves subagents alone', async ($, on) => {
  const files: Record<string, string> = {
    '/home/me/.claude/perfect/config.json': JSON.stringify({ mode: 'dynamic', level: 0, mainModel: 'sonnet', mainEffort: 'medium' }),
  }
  on('env.get', (_, e) => ({ value: e.name === 'HOME' ? '/home/me' : undefined }))
  on('fs.read', (_, e) => {
    const text = files[e.path]
    return text === undefined ? { deny: 'missing' } : { value: text }
  })
  const sent: { model: string; effort?: string | number }[] = []
  on('turn.step', async function* (_, e) {
    sent.push({ model: e.model, effort: e.effort })
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null }
  })
  const step = { turnId: 't1', index: 0, model: 'claude-opus-5-5', effort: 'xhigh', messageCount: 3 } as const
  const drain = async (input: Parameters<typeof $.turn.step>[0]) => {
    const stream = $.turn.step(input)
    while (!(await stream.next()).done);
  }

  await drain(step)
  await drain({ ...step, agentId: 'a1' })
  files['/home/me/.claude/perfect/config.json'] = JSON.stringify({ mode: 'dynamic', level: 3, mainModel: 'opusplan', mainEffort: 'high' })
  await drain(step)
  files['/home/me/.claude/perfect/config.json'] = JSON.stringify({ mode: 'eco', level: 1, mainModel: 'sonnet', mainEffort: 'high' })
  await drain(step)

  expect(sent).toEqual([
    { model: 'sonnet', effort: 'medium' },
    { model: 'claude-opus-5-5', effort: 'xhigh' },
    { model: 'sonnet', effort: 'high' },
    { model: 'claude-opus-5-5', effort: 'xhigh' },
  ])
})
