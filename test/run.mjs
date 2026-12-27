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
      model: { display_name: 'Claude Opus 5.6' },
      effort: { level: 'high' },
      context_window: { used_percentage: 42 },
      rate_limits: { five_hour: { used_percentage: 30, resets_at: Date.now() / 1000 + 1800 } },
    },
    { CLAUDE_CONFIG_DIR: tmp('status'), NO_COLOR: '1' },
  );
  assert.match(out, /Opus 5\.6 ·high/);
  assert.match(out, /42%/);
  assert.match(out, /5h 30%/);
});

test('installer applies and removes cleanly, keeping the user\'s own CLAUDE.md text', () => {
  const cfg = tmp('install');
  fs.writeFileSync(path.join(cfg, 'CLAUDE.md'), '# My own rules\n');
  fs.writeFileSync(path.join(cfg, 'settings.json'), JSON.stringify({ theme: 'dark', modelSettings: { opus: { autoCompactWindow: 500000 } } }));
  const run = (...args) => execFileSync('node', [path.join(PLUGIN, 'scripts', 'install-settings.mjs'), ...args], { env: { ...process.env, CLAUDE_CONFIG_DIR: cfg }, encoding: 'utf8' });
  run('apply', REPO);
  run('apply', REPO); // idempotent
  const md = fs.readFileSync(path.join(cfg, 'CLAUDE.md'), 'utf8');
  assert.equal(md.match(/perfect:begin/g).length, 1);
  assert.match(md, /# My own rules/);
  const settings = JSON.parse(fs.readFileSync(path.join(cfg, 'settings.json'), 'utf8'));
  assert.match(settings.statusLine.command, /statusline\.mjs/);
  assert.deepEqual(settings.modelSettings, { opus: { autoCompactWindow: 500000, effortLevel: 'high' }, sonnet: { effortLevel: 'high' } });
  assert.ok(fs.existsSync(path.join(cfg, 'agents', 'p-critic.md')));
  run('remove');
  assert.doesNotMatch(fs.readFileSync(path.join(cfg, 'CLAUDE.md'), 'utf8'), /perfect:begin/);
  const restored = JSON.parse(fs.readFileSync(path.join(cfg, 'settings.json'), 'utf8'));
  assert.equal(restored.statusLine, undefined);
  assert.equal(restored.theme, 'dark');
  assert.deepEqual(restored.modelSettings, { opus: { autoCompactWindow: 500000 } });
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

test('done gate sends Claude back once when code changed without a check or a review', () => {
  const project = tmp('gate');
  const env = { CLAUDE_PROJECT_DIR: project, CLAUDE_CONFIG_DIR: tmp('gate-cfg') };
  const send = (input) => hook('gate.mjs', { session_id: 's1', ...input }, env);
  const edit = (rel, text = 'const a = 1;') => send({ hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: path.join(project, rel), new_string: text } });
  const bash = (command, ev = 'PostToolUse') => send({ hook_event_name: ev, tool_name: 'Bash', tool_input: { command } });
  const stop = (extra = {}) => send({ hook_event_name: 'Stop', ...extra });
  const reason = (out) => JSON.parse(out).reason;

  edit('README.md');
  assert.equal(stop(), '', 'docs alone need nothing');
  edit('src/a.ts');
  bash('npm test', 'PostToolUseFailure');
  assert.equal(stop({ stop_hook_active: true }), '', 'never blocks twice in a row');
  const first = reason(stop());
  assert.match(first, /test/);
  assert.doesNotMatch(first, /p-critic/, 'one small file needs no review');
  assert.equal(stop(), '', 'asks once per change');
  edit('src/b.ts');
  bash('ls src');
  assert.match(reason(stop()), /p-critic/);
  edit('src/b.ts');
  bash('perfect run -- npx jest src');
  assert.equal(stop({ background_tasks: [{ type: 'subagent', agent_type: 'p-critic' }] }), '', 'waits for a running reviewer');
  send({ hook_event_name: 'SubagentStop', agent_type: 'p-critic' });
  assert.equal(stop(), '');
  edit('src/a.ts');
  bash('npm test');
  assert.equal(stop(), '', 'a small fix after the review needs no second review');

  fs.mkdirSync(path.join(project, '.claude'));
  fs.writeFileSync(path.join(project, '.claude', 'perfect.json'), '{"gate": false}');
  edit('src/c.ts');
  assert.equal(stop(), '');
});

test('post-edit flags cheats and secrets, not ordinary code', () => {
  const dir = tmp('cheats');
  const scan = (name, content) => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, content);
    return hook('post-edit.mjs', { tool_input: { file_path: file, content } }, { CLAUDE_PROJECT_DIR: dir, CLAUDE_CONFIG_DIR: tmp('cheats-cfg') });
  };
  assert.match(scan('a.spec.ts', "it.skip('adds', () => {});"), /skipped or focused test/);
  assert.match(scan('b.spec.ts', "  fdescribe('x', () => {});"), /skipped or focused test/);
  assert.match(scan('c.ts', '// @ts-ignore\nrun();'), /silenced/);
  assert.match(scan('d.ts', 'try {\n  run();\n} catch (error) {\n}'), /empty catch/);
  const secret = scan('e.ts', "const apiKey = 'abcd1234efgh5678';");
  assert.match(secret, /secret/);
  assert.doesNotMatch(secret, /abcd1234/, 'the value is not repeated');
  assert.equal(scan('f.ts', "chart.fit();\nconst tokenName = 'auth';\ntry { run(); } catch (error) { report(error); }"), '');
});

test('dependency guard asks before a new package arrives', () => {
  const project = tmp('deps');
  const manifest = path.join(project, 'package.json');
  fs.writeFileSync(manifest, JSON.stringify({ dependencies: { express: '^4.0.0' } }, null, 2));
  const env = { CLAUDE_PROJECT_DIR: project, CLAUDE_CONFIG_DIR: tmp('deps-cfg') };
  const ask = (tool_name, tool_input) => hook('deps.mjs', { tool_name, tool_input }, env);
  assert.match(ask('Bash', { command: 'npm install --save-dev lodash' }), /lodash/);
  assert.match(ask('Bash', { command: 'cd app && pnpm add zod' }), /zod/);
  for (const command of ['npm install', 'npm ci', 'npm test', 'npm install --prefix .claude/ui-harness', 'pip install -r requirements.txt', 'npm install 2>&1 | tail -3']) {
    assert.equal(ask('Bash', { command }), '', command);
  }
  assert.match(ask('Edit', { file_path: manifest, old_string: '"express": "^4.0.0"', new_string: '"express": "^4.0.0",\n    "axios": "^1.0.0"' }), /axios/);
  assert.equal(ask('Edit', { file_path: manifest, old_string: '^4.0.0', new_string: '^5.0.0' }), '', 'a version bump is not a new package');
  assert.match(ask('Write', { file_path: manifest, content: '{"devDependencies":{"vite":"1"}}' }), /vite/);
});

test('done gate counts real checks only, and leaves docs alone', () => {
  const project = tmp('checks');
  const env = { CLAUDE_PROJECT_DIR: project, CLAUDE_CONFIG_DIR: tmp('checks-cfg') };
  const blocked = (command, i) => {
    const send = (input) => hook('gate.mjs', { session_id: `s${i}`, ...input }, env);
    send({ hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: path.join(project, 'src/a.ts'), new_string: 'x' } });
    send({ hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command } });
    return send({ hook_event_name: 'Stop' }) !== '';
  };
  const checks = ['dotnet build Panther.sln', 'npm run build-node-libs', 'npm t', 'npm run type-check', 'npm -w web test', 'pnpm --filter web test', 'yarn workspace web test', 'cd web && CI=1 npx jest', 'node test/run.mjs', 'ruff check .', './gradlew test', 'perfect run -- npm test'];
  const others = ['cat jest.config.js', 'grep -rn eslint .', 'npm install -D vitest', 'git commit -m "fix jest"'];
  checks.forEach((c, i) => assert.equal(blocked(c, i), false, c));
  others.forEach((c, i) => assert.equal(blocked(c, 100 + i), true, c));
  const send = (input) => hook('gate.mjs', { session_id: 'docs', ...input }, env);
  send({ hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: path.join(project, 'docs/index.html'), new_string: 'x' } });
  assert.equal(send({ hook_event_name: 'Stop' }), '');
});

test('dependency guard reads commands the way a shell would', () => {
  const project = tmp('deps-cmd');
  fs.writeFileSync(path.join(project, 'package.json'), '{"dependencies":{"express":"1"}}');
  const env = { CLAUDE_PROJECT_DIR: project, CLAUDE_CONFIG_DIR: tmp('deps-cmd-cfg') };
  const ask = (command) => hook('deps.mjs', { tool_name: 'Bash', cwd: project, tool_input: { command } }, env);
  for (const command of ['CI=1 npm i lodash', 'sudo npm i lodash', '(npm i lodash)', 'npm --prefix web i lodash', 'pnpm -w add lodash', 'pnpm --filter web add lodash', 'python -m pip install lodash', 'uv add lodash', 'npm i "lodash"']) {
    assert.match(ask(command), /lodash/, command);
  }
  for (const command of ['npm install --registry https://r.example', 'npm install --loglevel error', 'npm install --omit dev', 'pnpm install --dir web', 'pip install --requirement requirements.txt', 'npm install > log.txt', 'npm install # restore deps', 'npm install & npm test', 'npm install express@5', 'git commit -m "notes\nnpm install foo"', "cat <<'END'\nnpm install foo\nEND"]) {
    assert.equal(ask(command), '', command);
  }
});

test('post-edit never repeats a secret, and ignores ordinary key names', () => {
  const dir = tmp('secrets');
  const scan = (name, content) => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, content);
    return hook('post-edit.mjs', { tool_input: { file_path: file, content } }, { CLAUDE_PROJECT_DIR: dir, CLAUDE_CONFIG_DIR: tmp('secrets-cfg') });
  };
  for (const [name, content] of [['a.ts', "const apiKey: any = 'abcd1234efgh5678';"], ['b.spec.ts', "it.only(x); const password = 'abcd1234efgh5678';"]]) {
    const out = scan(name, content);
    assert.match(out, /slop/);
    assert.doesNotMatch(out, /abcd1234/);
  }
  assert.equal(scan('c.ts', "const TOKEN_KEY = 'app.auth.token.v1';\nconst passwordLabel = 'settings.password.label';\nconst c = '.sk-loading-spinner-container-large';"), '');
});

test('a comment in prose is not commented-out code', () => {
  const dir = tmp('prose');
  const scan = (content) => {
    const file = path.join(dir, 'a.ts');
    fs.writeFileSync(file, content);
    return hook('post-edit.mjs', { tool_input: { file_path: file, content } }, { CLAUDE_PROJECT_DIR: dir, CLAUDE_CONFIG_DIR: tmp('prose-cfg') });
  };
  for (const prose of ['// if the start is less than 1 min before a recording, clamp it', '// for each channel we keep one socket', '// return early when offline', '// let the server decide', '// import order matters here', "// import the user's file"]) {
    assert.equal(scan(prose), '', prose);
  }
  for (const code of ['// const total = sum(items);', '// if (ready) {', '// return value;', '// await this.save(item);', "// import { x } from './x';", '// this.socket.close();', '// this.count++;', '// } else if (x) {']) {
    assert.match(scan(code), /commented-out code/, code);
  }
});

test('the first UI edit of a session brings the taste profile with it', () => {
  const dir = tmp('taste');
  const cfg = tmp('taste-cfg');
  const env = { CLAUDE_PROJECT_DIR: dir, CLAUDE_CONFIG_DIR: cfg };
  const edit = (name, extra = {}) => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, 'a { color: red; }');
    return hook('post-edit.mjs', { session_id: 's1', tool_input: { file_path: file }, ...extra }, env);
  };
  assert.equal(edit('a.scss'), '', 'no profile yet');
  fs.mkdirSync(path.join(cfg, 'perfect'), { recursive: true });
  fs.writeFileSync(path.join(cfg, 'perfect', 'taste.md'), '# My design taste\n- No orange (×1)\n');
  assert.equal(edit('a.service.ts'), '', 'not a UI file');
  assert.match(edit('a.scss'), /No orange/);
  assert.equal(edit('b.html'), '', 'once per session');
  assert.match(edit('b.html', { agent_id: 'builder-1' }), /No orange/, 'a subagent has its own context');
  assert.match(edit('c.scss', { session_id: 's2' }), /No orange/);
  fs.mkdirSync(path.join(dir, '.claude'));
  fs.writeFileSync(path.join(dir, '.claude', 'perfect.json'), '{"taste": false}');
  assert.equal(edit('d.scss', { session_id: 's3' }), '');
});

test('the formatter only runs where the project has chosen a style', () => {
  const dir = tmp('format');
  const bin = path.join(dir, 'node_modules', '.bin');
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, 'prettier'), '#!/usr/bin/env node\nrequire("fs").writeFileSync(process.argv.at(-1), "formatted");\n', { mode: 0o755 });
  const file = path.join(dir, 'src', 'a.ts');
  fs.mkdirSync(path.dirname(file));
  const edit = () => {
    fs.writeFileSync(file, 'const a = 1');
    hook('post-edit.mjs', { tool_input: { file_path: file } }, { CLAUDE_PROJECT_DIR: dir, CLAUDE_CONFIG_DIR: tmp('format-cfg') });
    return fs.readFileSync(file, 'utf8');
  };
  assert.equal(edit(), 'const a = 1', 'no config: the file keeps its own style');
  fs.writeFileSync(path.join(dir, 'package.json'), '{"prettier":{}}');
  assert.equal(edit(), 'formatted');
  fs.writeFileSync(path.join(dir, 'package.json'), '{}');
  fs.writeFileSync(path.join(dir, '.prettierrc'), '{}');
  assert.equal(edit(), 'formatted');
});
