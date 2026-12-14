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

test('the status row above the prompt shows buddy, budget, context, 5h window and job', async ($, on) => {
  const files: Record<string, string> = {
    '/home/me/.claude/perfect/state.json': JSON.stringify({ mood: 'idle', job: { tasks: [{ status: 'completed' }, { status: 'pending' }] } }),
    '/home/me/.claude/perfect/config.json': JSON.stringify({ mode: 'dynamic', level: 5 }),
    '/home/me/.claude/perfect/buddy.json': JSON.stringify({ name: 'Shaki' }),
  }
  on('env.get', (_, e) => ({ value: e.name === 'HOME' ? '/home/me' : undefined }))
  on('fs.read', (_, e) => (e.path in files ? { value: files[e.path] } : { deny: 'missing' }))
  on('fs.write', (_, e) => {
    if ('text' in e) files[e.path] = e.text
    return { value: undefined }
  })
  on('session.measure', (_, e) => ({ changed: e.changed }))
  const resetsAt = new Date(Date.now() + 30 * 60e3).toISOString()
  await $.session.measure({
    context: { window: 200000, percent: 42, usd: 0 },
    rateLimits: [{ kind: 'five_hour', percentUsed: 30, resetsAt, source: 'api' }],
    changed: ['context', 'rateLimits'],
  })
  expect(JSON.parse(files['/home/me/.claude/perfect/limits.json'] ?? '{}').rate_limits.five_hour.used_percentage).toBe(30)

  const ui = await $.ui.mount({ plugin: 'perfect-desk', component: 'AbovePrompt', surface: 'desktop', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 3 } })
  const row = await ui.find({ type: 'Text', text: /ctx/ })
  expect(row?.text).toContain('⚡plenty')
  expect(row?.text).toContain('ctx 42%')
  expect(row?.text).toContain('5h 30%')
  expect(row?.text).toContain('job 1/2')
  expect((await ui.find({ type: 'Text', text: /Shaki/ }))?.text).toContain('(•ᴗ•) Shaki')
  await ui.unmount()
})
