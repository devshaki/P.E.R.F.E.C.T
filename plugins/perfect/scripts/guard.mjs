#!/usr/bin/env node
// Conventions guard: when Claude creates a NEW file whose kind has a recorded home in
// .claude/conventions.md, and the path is outside that home, ask the user first.
//
// conventions.md holds a fenced block, written by /p learn:
//   ```perfect-locations
//   *.dto.ts       => libs/panther-common/src/backend/class-dto/**
//   *.interface.ts => libs/panther-common/src/shared/interfaces/**, apps/*/src/**/models/**
//   ```
import fs from 'node:fs';
import path from 'node:path';
import { appendEvent, projectSwitches, readJSON, readStdinJSON, STATE_FILE, writeJSON } from './lib.mjs';

const input = await readStdinJSON();
const projectDir = process.env.CLAUDE_PROJECT_DIR || input.cwd;
const filePath = input.tool_input?.file_path;
if (!projectDir || !filePath || fs.existsSync(filePath)) process.exit(0);
if (projectSwitches(projectDir).guard === false) process.exit(0);

let conventions;
try {
  conventions = fs.readFileSync(path.join(projectDir, '.claude', 'conventions.md'), 'utf8');
} catch {
  process.exit(0);
}

const block = conventions.match(/```perfect-locations\n([\s\S]*?)```/);
if (!block) process.exit(0);

const globToRegExp = (glob) =>
  new RegExp(
    '^' +
      glob
        .trim()
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*\*\/?/g, '\u0000')
        .replace(/\*/g, '[^/]*')
        .replace(/\u0000/g, '.*') +
      '$',
  );

const relative = path.relative(projectDir, filePath).split(path.sep).join('/');
const fileName = path.basename(filePath);

for (const line of block[1].split('\n')) {
  const [pattern, homes] = line.split('=>');
  if (!pattern || !homes || !globToRegExp(pattern).test(fileName)) continue;
  const allowed = homes.split(',').map((h) => h.trim()).filter(Boolean);
  if (allowed.some((home) => globToRegExp(home).test(relative))) process.exit(0);

  const state = readJSON(STATE_FILE, {});
  writeJSON(STATE_FILE, { ...state, mood: 'grumpy', moodAt: Date.now() });
  appendEvent({ ev: 'Guard', file: fileName, sid: input.session_id });

  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'ask',
        permissionDecisionReason:
          `Project convention: ${pattern.trim()} files live in ${allowed.join(' or ')} ` +
          `(.claude/conventions.md). "${relative}" is outside that. Approve only if this is intentional.`,
      },
    }),
  );
  process.exit(0);
}
