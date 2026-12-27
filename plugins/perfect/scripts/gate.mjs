#!/usr/bin/env node
// Done gate: records code edits, passing checks and reviews per session. If Claude tries to
// finish with code that was not checked (or a bigger change not reviewed), send it back once.
import path from 'node:path';
import { projectSwitches, readJSON, readStdinJSON, STATE_FILE, updateState } from './lib.mjs';

const CODE = /\.(ts|tsx|js|jsx|mjs|cjs|html|scss|css|vue|svelte|py|go|rs|java|kt|swift|c|cc|cpp|h|cs|rb|php|sh)$/;
// Matched at the start of each command, so `cat jest.config.js` is not a test run.
// A passing exit code is all a hook can see, so `npm test | tail` counts.
const PREFIX = /^[\s(]*(?:(?:\w+=\S*|env|time|sudo|npx|bunx|pnpm exec|perfect run --)\s+)*(?:\S*node_modules\/\.bin\/)?/;
const CHECK = new RegExp(
  '^(?:' +
    [
      String.raw`(?:npm|pnpm|yarn|bun)(?:\s+(?:(?:-w|-C|--prefix|--filter|--workspace|--dir)[ =]\S+|workspace\s+\S+|-\S+))*\s+(?:t|(?:run\s+)?(?:test|lint|build|type-?check|check|e2e)(?:[:-]\S+)?)`,
      'jest|vitest|pytest|tsc|eslint|mypy|rspec|ctest|xcodebuild',
      'ruff check|biome (?:check|lint)|playwright test|deno (?:test|check|lint)',
      '(?:ng|nx) (?:test|build|lint|affected)|cargo (?:test|check)|go (?:test|vet)|dotnet (?:test|build)',
      String.raw`make (?:test|check)|swift (?:test|build)|mvn (?:test|verify)|(?:\./)?gradlew? (?:test|check)`,
      String.raw`claude plugin (?:test|validate)|python3? -m (?:pytest|unittest)|node (?:--test|\S*(?:test|spec|shot\.mjs)\S*)`,
    ].join('|') +
    String.raw`)(?=$|[\s)])`,
);
const isCheck = (command) => command.split(/&&|\|\||[;|\n]/).some((part) => CHECK.test(part.replace(PREFIX, '')));
const REVIEWER = /critic|review/i;
const REVIEW_FILES = 2;
const REVIEW_LINES = 40;
const KEPT_SESSIONS = 20;

const input = await readStdinJSON();
const ev = input.hook_event_name;
const sid = input.session_id;
const projectDir = process.env.CLAUDE_PROJECT_DIR || input.cwd;
if (!sid || !projectDir || projectSwitches(projectDir).gate === false) process.exit(0);

function record(change) {
  updateState((state) => {
    const { [sid]: mine = { files: [], lines: 0, unchecked: false }, ...others } = state.gate || {};
    change(mine);
    return { ...state, gate: Object.fromEntries([...Object.entries(others).slice(1 - KEPT_SESSIONS), [sid, mine]]) };
  });
}

const ti = input.tool_input || {};

if (ev === 'PostToolUse' && ti.file_path) {
  const file = path.relative(projectDir, ti.file_path);
  if (file.startsWith('..') || !CODE.test(file) || file.startsWith('docs/') || !/^(Edit|Write|MultiEdit)$/.test(input.tool_name)) process.exit(0);
  const added = [ti.content, ti.new_string, ...(ti.edits || []).map((e) => e.new_string)].filter(Boolean).join('\n');
  record((g) => {
    if (!g.files.includes(file)) g.files.push(file);
    g.lines += added.split('\n').length;
    g.unchecked = true;
    g.asked = false;
  });
} else if (ev === 'PostToolUse' && isCheck(ti.command || '')) {
  record((g) => {
    g.unchecked = false;
  });
} else if (ev === 'SubagentStop' && REVIEWER.test(input.agent_type || '')) {
  record((g) => {
    g.files = [];
    g.lines = 0;
  });
} else if (ev === 'Stop' && !input.stop_hook_active) {
  if ((input.background_tasks || []).some((t) => t.type === 'subagent')) process.exit(0);
  const mine = readJSON(STATE_FILE, {}).gate?.[sid];
  if (!mine || mine.asked) process.exit(0);
  const missing = [];
  if (mine.unchecked) missing.push('run the affected tests or type check (or say plainly why no check applies here)');
  if (mine.files.length >= REVIEW_FILES || mine.lines >= REVIEW_LINES) missing.push('have p-critic review the diff and fix what it finds');
  if (!missing.length) process.exit(0);
  record((g) => {
    g.asked = true;
  });
  process.stdout.write(JSON.stringify({ decision: 'block', reason: `perfect done gate: code changed. Before finishing, ${missing.join('; and ')}.` }));
}
