#!/usr/bin/env node
// PostToolUse on Edit/Write/MultiEdit: format + lint the touched file with the project's
// own tools, and scan the new text for AI slop. Silent when clean, apart from
// handing over the taste profile on the first UI edit.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { appendEvent, emitContext, projectSwitches, readJSON, readStdinJSON, STATE_DIR, updateState } from './lib.mjs';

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
let taste = '';

// Remember recent UI work so the prompt hook can catch design feedback on the preview.
if (/^(html|scss|css|vue|svelte)$/.test(ext) || /\.component\.(ts|tsx)$|\.(tsx|jsx)$/.test(file)) {
  let profile = '';
  try {
    profile = fs.readFileSync(path.join(STATE_DIR, 'taste.md'), 'utf8');
  } catch {
    // no profile yet
  }
  const reader = `${input.session_id}:${input.agent_id || 'main'}`;
  const wanted = switches.taste !== false && /^- /m.test(profile);
  updateState((state) => {
    const tasted = state.tasted || [];
    if (!wanted || tasted.includes(reader)) return { ...state, lastUiAt: Date.now() };
    taste =
      `perfect: the user's design taste. Check this UI work against it and fix what breaks it. ` +
      `When they repeat a point, raise its (×N); ×3 is a hard rule.\n${profile}`;
    return { ...state, lastUiAt: Date.now(), tasted: [...tasted, reader].slice(-50) };
  });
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

// Without a config Prettier applies its own defaults and rewrites the whole file.
function hasPrettierConfig() {
  for (let dir = path.dirname(file); dir !== path.dirname(dir); dir = path.dirname(dir)) {
    const names = fs.readdirSync(dir);
    if (names.some((n) => /^(\.prettierrc(\..+)?|prettier\.config\.[cm]?[jt]s)$/.test(n))) return true;
    if (names.includes('package.json') && readJSON(path.join(dir, 'package.json'), {}).prettier) return true;
    if (names.includes('.git')) break;
  }
  return false;
}

if (switches.format !== false && hasPrettierConfig()) run('prettier', ['--write', '--log-level', 'warn']);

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
  // A value with a digit that is not a dotted i18n or storage key.
  const SECRET = /(api[_-]?key|secret|password|token)\w*['"]?(\s*:\s*\w+)?\s*[:=]\s*['"](?=[^'"\s]*\d)(?![a-z0-9]+(\.[a-z0-9]+)+['"])[^'"\s]{12,}['"]|\b(sk-(?=[\w-]*\d)[\w-]{20,}|AKIA[0-9A-Z]{16}|ghp_\w{36})\b/i;
  // Wider than SECRET: when in doubt, do not repeat the line.
  const LOOSE_SECRET = /(key|secret|password|token)[^'"]*['"][^'"\s]{12,}['"]/i;
  const rules = [
    [/(:\s*any\b|<any>|\bas any\b)/, '`any` type: use the real type (check the shared lib first)', ['ts', 'tsx']],
    [/console\.(log|debug)\(/, 'console.log left in: remove it or use the project logger', isTest || isScript ? [] : null],
    [/\b(TODO|FIXME|XXX)\b/, 'TODO/FIXME: finish it now or ask the user', null],
    [/(\.\.\.\s*(rest|existing) (of )?(the )?code|your code here|implement (me|this)|lorem ipsum)/i, 'placeholder text', null],
    [/^\s*\/\/\s*((const|let)\s+[\w{[].*=|(if|for)\s*\(|return\b.*;|await\s.*\(|this\.\w+.*[(=]|import\s.*['"];?\s*$|this\.[\w.]+\s*(\+\+|--|[-+*/]=)|\}\s*else\b.*\{)/m, 'commented-out code: delete it', null],
    [/\b(it|test|describe)\.(skip|only)\(|^\s*(fit|fdescribe|xit|xdescribe)\(/m, 'skipped or focused test: fix it, never switch it off', null],
    [/@ts-(ignore|nocheck)|eslint-disable/, 'type or lint check silenced: fix the cause', null],
    [/catch\s*(\([^)]*\))?\s*\{\s*\}/, 'empty catch: handle the error or let it throw', null],
    [SECRET, 'possible secret in the code: move it to config or env', isTest ? [] : null],
  ];
  for (const [pattern, message, exts] of rules) {
    if (exts && !exts.includes(ext)) continue;
    const found = pattern.exec(added);
    if (!found) continue;
    const line = added.slice(added.lastIndexOf('\n', found.index) + 1).split('\n')[0];
    findings.push(SECRET.test(line) || LOOSE_SECRET.test(line) ? `slop: ${message}` : `slop: ${message} → \`${line.trim().slice(0, 80)}\``);
  }
}

if (findings.length) {
  updateState((state) => ({ ...state, mood: 'grumpy', moodAt: Date.now() }));
  appendEvent({ ev: 'Slop', file: path.basename(file), sid: input.session_id });
}

const report = findings.length ? `perfect checks on ${path.relative(projectDir || '', file)}:\n${findings.join('\n')}` : '';
if (report || taste) emitContext('PostToolUse', [report, taste].filter(Boolean).join('\n\n'));
