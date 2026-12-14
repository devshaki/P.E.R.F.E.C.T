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
