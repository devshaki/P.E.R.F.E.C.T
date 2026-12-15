// End-to-end checks for the hook scripts, the mode engine, the installer and the shared scene.
// Run: node --test test/   (no dependencies)
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGIN = path.join(REPO, 'plugins', 'perfect');
const tmp = (name) => fs.mkdtempSync(path.join(os.tmpdir(), `perfect-${name}-`));

function hook(script, input, env = {}) {
  return execFileSync('node', [path.join(PLUGIN, 'scripts', script)], {
    input: JSON.stringify(input),
    env: { ...process.env, ...env },
    encoding: 'utf8',
  });
}

test('dynamic budget: burn rate, use-it-or-lose-it and the weekly ceiling', async () => {
  process.env.CLAUDE_CONFIG_DIR = tmp('modes');
  const { budgetLevel, LEVELS } = await import(path.join(PLUGIN, 'scripts', 'modes.mjs'));
  const now = Date.now();
  const at = (used5, left5, used7 = 20, left7 = 4 * 1440) => ({
    five_hour: { used_percentage: used5, resets_at: (now + left5 * 60e3) / 1000 },
    seven_day: { used_percentage: used7, resets_at: (now + left7 * 60e3) / 1000 },
  });
  const name = (rl) => LEVELS[budgetLevel(rl, now).level].name;
  assert.equal(name(at(30, 30)), 'plenty');
  assert.equal(name(at(50, 240)), 'critical');
  assert.equal(name(at(96, 90)), 'critical');
  assert.equal(name(at(10, 240)), 'good');
  assert.equal(name(at(47, 103)), 'steady'); // 53% left is not all spendable: 15% stays in reserve
  assert.equal(name(at(88, 60)), 'critical');
  assert.equal(name(at(20, 200, 80)), 'tight');
  assert.equal(budgetLevel(undefined, now), null);
});

test('conventions guard asks before a DTO lands outside its home', () => {
  const project = tmp('guard');
  fs.mkdirSync(path.join(project, '.claude'));
  fs.writeFileSync(
    path.join(project, '.claude', 'conventions.md'),
    '```perfect-locations\n*.dto.ts => libs/common/src/dto/**\n```\n',
  );
  const env = { CLAUDE_PROJECT_DIR: project, CLAUDE_CONFIG_DIR: tmp('guard-cfg') };
  const wrong = hook('guard.mjs', { tool_input: { file_path: path.join(project, 'apps/api/src/room.dto.ts') } }, env);
  assert.match(JSON.parse(wrong).hookSpecificOutput.permissionDecision, /ask/);
  const right = hook('guard.mjs', { tool_input: { file_path: path.join(project, 'libs/common/src/dto/room.dto.ts') } }, env);
  assert.equal(right, '');
});

test('post-edit flags slop and stays silent on clean code', () => {
  const dir = tmp('slop');
  const file = path.join(dir, 'room.service.ts');
  const env = { CLAUDE_PROJECT_DIR: dir, CLAUDE_CONFIG_DIR: tmp('slop-cfg') };
  const dirty = 'export function load(x: any) {\n  console.log(x);\n  // TODO handle errors\n}\n';
  fs.writeFileSync(file, dirty);
  const out = JSON.parse(hook('post-edit.mjs', { tool_input: { file_path: file, content: dirty } }, env));
  const text = out.hookSpecificOutput.additionalContext;
  assert.match(text, /`any`/);
  assert.match(text, /console\.log/);
  assert.match(text, /TODO/);
  const clean = 'export function load(id: string): string {\n  return id.trim();\n}\n';
  fs.writeFileSync(file, clean);
  assert.equal(hook('post-edit.mjs', { tool_input: { file_path: file, content: clean } }, env), '');
});

test('event bus tracks helpers and job progress from the task list', () => {
  const cfg = tmp('events');
  const env = { CLAUDE_CONFIG_DIR: cfg };
  const send = (e) => hook('events.mjs', { session_id: 's', ...e }, env);
  send({ hook_event_name: 'SessionStart' });
  send({ hook_event_name: 'UserPromptSubmit', prompt: 'Add room filters to the rooms page with a DTO' });
  send({ hook_event_name: 'PreToolUse', tool_name: 'TaskCreate', tool_input: { subject: 'Add DTO' } });
  send({ hook_event_name: 'PreToolUse', tool_name: 'TaskCreate', tool_input: { subject: 'Wire UI' } });
  send({ hook_event_name: 'PreToolUse', tool_name: 'TaskUpdate', tool_input: { taskId: '1', status: 'completed' } });
  send({ hook_event_name: 'SubagentStart', agent_id: 'a1', agent_type: 'p-builder' });
  const state = JSON.parse(fs.readFileSync(path.join(cfg, 'perfect', 'state.json'), 'utf8'));
  assert.equal(state.job.goal, 'Add room filters to the rooms page with a DTO');
  assert.deepEqual(state.job.tasks.map((t) => t.status), ['completed', 'pending']);
  assert.equal(state.agents.a1.type, 'p-builder');
  send({ hook_event_name: 'SubagentStop', agent_id: 'a1' });
  send({ hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'git commit -m "x"' } });
  const after = JSON.parse(fs.readFileSync(path.join(cfg, 'perfect', 'state.json'), 'utf8'));
  assert.deepEqual(after.agents, {});
  assert.equal(after.mood, 'celebrating');
});

test('event bus keeps every helper when hooks fire at the same moment', async () => {
  const cfg = tmp('race');
  const script = path.join(PLUGIN, 'scripts', 'events.mjs');
  const fire = (id) =>
    new Promise((resolve) => {
      const child = spawn('node', [script], { env: { ...process.env, CLAUDE_CONFIG_DIR: cfg } });
      child.on('close', resolve);
      child.stdin.end(JSON.stringify({ session_id: 's', hook_event_name: 'SubagentStart', agent_id: `a${id}`, agent_type: 'p-scout' }));
    });
  await Promise.all(Array.from({ length: 8 }, (_, i) => fire(i)));
  const state = JSON.parse(fs.readFileSync(path.join(cfg, 'perfect', 'state.json'), 'utf8'));
  assert.equal(Object.keys(state.agents).length, 8);
});

test('event bus clears a lock left behind by a crashed hook', () => {
  const cfg = tmp('stale');
  const lock = path.join(cfg, 'perfect', 'state.json.lock');
  fs.mkdirSync(lock, { recursive: true });
  const old = new Date(Date.now() - 10e3);
  fs.utimesSync(lock, old, old);
  hook('events.mjs', { session_id: 's', hook_event_name: 'SubagentStart', agent_id: 'a1', agent_type: 'p-scout' }, { CLAUDE_CONFIG_DIR: cfg });
  const state = JSON.parse(fs.readFileSync(path.join(cfg, 'perfect', 'state.json'), 'utf8'));
  assert.equal(state.agents.a1.type, 'p-scout');
  assert.equal(fs.existsSync(lock), false);
});

test('event bus tracks the desktop app task list (update_plan)', () => {
  const cfg = tmp('plan');
  const env = { CLAUDE_CONFIG_DIR: cfg };
  const plan = (tool_input) => hook('events.mjs', { session_id: 's', hook_event_name: 'PreToolUse', tool_name: 'mcp__ccd_turn__update_plan', tool_input }, env);
  const tasks = () => JSON.parse(fs.readFileSync(path.join(cfg, 'perfect', 'state.json'), 'utf8')).job.tasks;
  plan({
    intro: 'x',
    scope: 'first_task',
    items: [
      { content: 'Read the map', status: 'in_progress' },
      { content: 'Fix the bug', status: 'pending' },
      { content: 'Run tests', status: 'pending' },
    ],
  });
  assert.deepEqual(tasks().map((t) => [t.title, t.status]), [['Read the map', 'in_progress'], ['Fix the bug', 'pending'], ['Run tests', 'pending']]);
  plan({ advance: true });
  assert.deepEqual(tasks().map((t) => t.status), ['completed', 'in_progress', 'pending']);
  plan({ done: [2], start: 3 });
  assert.deepEqual(tasks().map((t) => t.status), ['completed', 'completed', 'in_progress']);
});

test('prompt hook switches to "investigate yourself" and catches design feedback', () => {
  const cfg = tmp('prompt');
  fs.mkdirSync(path.join(cfg, 'perfect'), { recursive: true });
  fs.writeFileSync(path.join(cfg, 'perfect', 'state.json'), JSON.stringify({ lastUiAt: Date.now() }));
  const out = hook('prompt.mjs', { prompt: "I don't have more, it looks too cloudy" }, { CLAUDE_CONFIG_DIR: cfg });
  const text = JSON.parse(out).hookSpecificOutput.additionalContext;
  assert.match(text, /no more context/);
  assert.match(text, /taste\.md/);
});

test('status line renders model, effort, context and the 5h window', () => {
  const out = hook(
    'statusline.mjs',
    {
      model: { display_name: 'Claude Opus 5.5' },
      effort: { level: 'high' },
      context_window: { used_percentage: 42 },
      rate_limits: { five_hour: { used_percentage: 30, resets_at: Date.now() / 1000 + 1800 } },
    },
    { CLAUDE_CONFIG_DIR: tmp('status'), NO_COLOR: '1' },
  );
  assert.match(out, /Opus 5\.5 ·high/);
  assert.match(out, /42%/);
  assert.match(out, /5h 30%/);
});

test('installer applies and removes cleanly, keeping the user\'s own CLAUDE.md text', () => {
  const cfg = tmp('install');
  fs.writeFileSync(path.join(cfg, 'CLAUDE.md'), '# My own rules\n');
  fs.writeFileSync(path.join(cfg, 'settings.json'), JSON.stringify({ theme: 'dark' }));
  const run = (...args) => execFileSync('node', [path.join(PLUGIN, 'scripts', 'install-settings.mjs'), ...args], { env: { ...process.env, CLAUDE_CONFIG_DIR: cfg }, encoding: 'utf8' });
  run('apply', REPO);
  run('apply', REPO); // idempotent
  const md = fs.readFileSync(path.join(cfg, 'CLAUDE.md'), 'utf8');
  assert.equal(md.match(/perfect:begin/g).length, 1);
  assert.match(md, /# My own rules/);
  const settings = JSON.parse(fs.readFileSync(path.join(cfg, 'settings.json'), 'utf8'));
  assert.match(settings.statusLine.command, /statusline\.mjs/);
  assert.ok(fs.existsSync(path.join(cfg, 'agents', 'p-critic.md')));
  run('remove');
  assert.doesNotMatch(fs.readFileSync(path.join(cfg, 'CLAUDE.md'), 'utf8'), /perfect:begin/);
  const restored = JSON.parse(fs.readFileSync(path.join(cfg, 'settings.json'), 'utf8'));
  assert.equal(restored.statusLine, undefined);
  assert.equal(restored.theme, 'dark');
  assert.ok(!fs.existsSync(path.join(cfg, 'agents', 'p-critic.md')));
});

test('scene: desktop copy matches, and both worlds render job progress', async () => {
  const a = fs.readFileSync(path.join(PLUGIN, 'world', 'scene.js'), 'utf8');
  const b = fs.readFileSync(path.join(REPO, 'plugins', 'perfect-desk', 'hooks', 'scene.js'), 'utf8');
  assert.equal(a, b, 'run: cp plugins/perfect/world/scene.js plugins/perfect-desk/hooks/scene.js');
  const { renderScene } = await import(path.join(PLUGIN, 'world', 'scene.js'));
  const job = { goal: 'Ship filters', tasks: [{ title: 'DTO', status: 'completed' }, { title: 'UI', status: 'in_progress' }] };
  assert.match(renderScene({ world: 'pitcrew', job, helpers: [] }), /1\/2/);
  assert.match(renderScene({ world: 'classroom', job, helpers: [] }), /1\/2 done/);
  assert.match(renderScene({ world: 'pitcrew', job, helpers: [] }), /^<svg [^>]*width="1280" height="720"/, 'a size of its own, so the desktop pane draws it full width');
});

test('desktop bridge: limits.json from the desk mod drives dynamic mode on each prompt', () => {
  const cfg = tmp('bridge');
  fs.mkdirSync(path.join(cfg, 'perfect'), { recursive: true });
  fs.writeFileSync(path.join(cfg, 'perfect', 'config.json'), JSON.stringify({ mode: 'dynamic', level: 3 }));
  const resets = new Date(Date.now() + 30 * 60e3).toISOString();
  fs.writeFileSync(
    path.join(cfg, 'perfect', 'limits.json'),
    JSON.stringify({ at: Date.now(), rate_limits: { five_hour: { used_percentage: 30, resets_at: resets } } }),
  );
  const env = { CLAUDE_CONFIG_DIR: cfg };
  hook('prompt.mjs', { prompt: 'hi' }, env); // first reading: pending
  const pending = JSON.parse(fs.readFileSync(path.join(cfg, 'perfect', 'config.json'), 'utf8'));
  assert.equal(pending.pending, 5);
  pending.pendingSince = Date.now() - 61e3; // held for a minute
  fs.writeFileSync(path.join(cfg, 'perfect', 'config.json'), JSON.stringify(pending));
  const out = hook('prompt.mjs', { prompt: 'next' }, env);
  assert.match(JSON.parse(out).hookSpecificOutput.additionalContext, /Budget level: plenty/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(cfg, 'settings.json'), 'utf8')).model, 'opus');
  const applied = JSON.parse(fs.readFileSync(path.join(cfg, 'perfect', 'config.json'), 'utf8'));
  assert.deepEqual([applied.mainModel, applied.mainEffort], ['opus', 'xhigh']); // what the desk mod steers the open chat to
});

test('only the front door shows in the / menu, so /perfect cannot complete to a skill', () => {
  const skills = path.join(PLUGIN, 'skills');
  for (const name of fs.readdirSync(skills)) {
    const front = fs.readFileSync(path.join(skills, name, 'SKILL.md'), 'utf8').split('\n---')[0];
    assert.match(front, /^user-invocable: false$/m, `${name} is in the / menu`);
  }
  assert.deepEqual(fs.readdirSync(path.join(PLUGIN, 'commands')), ['perfect.md']);
});
