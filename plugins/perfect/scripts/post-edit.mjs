#!/usr/bin/env node
// PostToolUse on Edit/Write/MultiEdit: format + lint the touched file with the project's
// own tools, and scan the new text for AI slop. Reports problems only; silent when clean.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { appendEvent, emitContext, projectSwitches, readJSON, readStdinJSON, STATE_FILE, writeJSON } from './lib.mjs';

const input = await readStdinJSON();
const toolInput = input.tool_input || {};
const file = toolInput.file_path;
if (!file || !fs.existsSync(file)) process.exit(0);

const projectDir = process.env.CLAUDE_PROJECT_DIR || input.cwd;
const switches = projectSwitches(projectDir);
const ext = path.extname(file).slice(1);
const CODE = new Set(['ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'html', 'scss', 'css', 'vue', 'svelte']);
if (!CODE.has(ext) && ext !== 'json') process.exit(0);

const findings = [];

// Remember recent UI work so the prompt hook can catch design feedback on the preview.
if (/^(html|scss|css|vue|svelte)$/.test(ext) || /\.component\.(ts|tsx)$|\.(tsx|jsx)$/.test(file)) {
  const state = readJSON(STATE_FILE, {});
  writeJSON(STATE_FILE, { ...state, lastUiAt: Date.now() });
}

/** Nearest directory (walking up from the file) that has node_modules/.bin/<tool>. */
function localBin(tool) {
  let dir = path.dirname(file);
  while (dir !== path.dirname(dir)) {
    const bin = path.join(dir, 'node_modules', '.bin', tool);
    if (fs.existsSync(bin)) return { bin, cwd: dir };
    dir = path.dirname(dir);
  }
  return null;
}

function run(tool, args) {
  const found = localBin(tool);
  if (!found) return null;
  try {
    execFileSync(found.bin, [...args, file], { cwd: found.cwd, stdio: 'pipe', timeout: 25e3 });
    return '';
  } catch (error) {
    return `${error.stdout || ''}${error.stderr || ''}`.trim();
  }
}

if (switches.format !== false) run('prettier', ['--write', '--log-level', 'warn']);

if (switches.lint !== false && /^(ts|tsx|js|jsx|mjs|cjs|html)$/.test(ext)) {
  const out = run('eslint', ['--format', 'unix', '--no-warn-ignored']);
  if (out) {
    const lines = out.split('\n').filter((l) => l.includes(':') && !/problems?\)?$/.test(l));
    if (lines.length) findings.push(`eslint:\n${lines.slice(0, 12).join('\n')}${lines.length > 12 ? `\n…${lines.length - 12} more` : ''}`);
  }
}

if (switches.slop !== false && CODE.has(ext)) {
  const added = [toolInput.content, toolInput.new_string, ...(toolInput.edits || []).map((e) => e.new_string)]
    .filter(Boolean)
    .join('\n');
  const isTest = /\.(spec|test)\.[jt]sx?$/.test(file);
  const isScript = /(^|\/)(scripts|bin|tools)\//.test(file) || ext === 'mjs';
  const rules = [
    [/(:\s*any\b|<any>|\bas any\b)/, '`any` type: use the real type (check the shared lib first)', ['ts', 'tsx']],
    [/console\.(log|debug)\(/, 'console.log left in: remove it or use the project logger', isTest || isScript ? [] : null],
    [/\b(TODO|FIXME|XXX)\b/, 'TODO/FIXME: finish it now or ask the user', null],
    [/(\.\.\.\s*(rest|existing) (of )?(the )?code|your code here|implement (me|this)|lorem ipsum)/i, 'placeholder text', null],
    [/^\s*\/\/\s*(const|let|return|if|for|await|this\.|import)\b/m, 'commented-out code: delete it', null],
  ];
  for (const [pattern, message, exts] of rules) {
    if (exts && !exts.includes(ext)) continue;
    const line = added.split('\n').find((l) => pattern.test(l));
    if (line) findings.push(`slop: ${message} → \`${line.trim().slice(0, 80)}\``);
  }
}

if (findings.length) {
  const state = readJSON(STATE_FILE, {});
  writeJSON(STATE_FILE, { ...state, mood: 'grumpy', moodAt: Date.now() });
  appendEvent({ ev: 'Slop', file: path.basename(file), sid: input.session_id });
  emitContext('PostToolUse', `perfect checks on ${path.relative(projectDir || '', file)}:\n${findings.join('\n')}`);
}
