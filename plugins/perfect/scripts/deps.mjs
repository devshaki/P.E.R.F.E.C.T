#!/usr/bin/env node
// PreToolUse on Bash/Write/Edit: ask the user before a new package enters the project.
import fs from 'node:fs';
import path from 'node:path';
import { projectSwitches, readStdinJSON } from './lib.mjs';

const INSTALL =
  /^[\s(]*(?:(?:\w+=\S*|sudo|env)\s+)*((?:npm|pnpm|yarn|bun)(?:\s+-\S+(?:\s+[^-\s]\S*)??)*?\s+(?:install|i|add)|(?:python3? -m )?pip3? install|uv (?:add|pip install)|poetry add|cargo add|go get)(?=\s)(.*)/;
// Flags whose next word is a value, not a package.
const VALUE_FLAGS = '--prefix|--filter|--workspace|--dir|--registry|--loglevel|--omit|--include|--tag|--cache|--requirement|--constraint|--editable|--index-url|--extra-index-url|--target|-r|-c|-e|-C|-t|-i';
const SECTIONS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];

const input = await readStdinJSON();
const ti = input.tool_input || {};
const projectDir = process.env.CLAUDE_PROJECT_DIR || input.cwd;
if (projectSwitches(projectDir).deps === false) process.exit(0);

function fromCommand(command) {
  const shell = command
    .replace(/<<-?\s*(['"]?)(\w+)\1[\s\S]*?\n\s*\2(?=\n|$)/g, '')
    .replace(/"(?:\\.|[^"\\])*"|'[^']*'/g, (quoted) => (quoted.includes('\n') ? '' : quoted))
    .replace(/(^|\s)#.*$/gm, '$1')
    .replace(/(?:\d|&)?>>?(?:&\d|\s*[^\s;&|]+)|<\s*[^\s;&|]+/g, '');
  return shell.split(/&&|\|\||[;|&\n]/).flatMap((part) => {
    const match = INSTALL.exec(part);
    if (!match) return [];
    const [, verb, rest] = match;
    // -w takes a workspace name in npm, and is a plain switch in pnpm.
    const flags = new RegExp(`(^|\\s)(${VALUE_FLAGS}${verb.startsWith('npm') ? '|-w' : ''})[ =]\\S+`, 'g');
    const args = rest
      .replace(flags, ' ')
      .split(/\s+/)
      .map((a) => a.replace(/["')]/g, ''))
      .filter((a) => a && !/^[-./~]|\$/.test(a));
    if (!/^(npm|pnpm|yarn|bun)/.test(verb)) return args;
    const known = new Set([input.cwd, projectDir].flatMap((dir) => manifestNames(path.join(dir || '.', 'package.json'))));
    return args.filter((a) => !known.has(a.replace(/(?<=.)@.*$/, '')));
  });
}

function manifestNames(file) {
  try {
    return names(fs.readFileSync(file, 'utf8')) || [];
  } catch {
    return [];
  }
}

function names(text) {
  try {
    const manifest = JSON.parse(text);
    return SECTIONS.flatMap((s) => Object.keys(manifest[s] || {}));
  } catch {
    return null;
  }
}

function fromManifest(file) {
  let before = '';
  try {
    before = fs.readFileSync(file, 'utf8');
  } catch {
    // a new package.json: every package in it is new
  }
  const edits = ti.edits || (ti.old_string === undefined ? [] : [ti]);
  const after = ti.content ?? edits.reduce((text, e) => text.replace(e.old_string, () => e.new_string), before);
  const next = names(after);
  const prev = new Set(names(before) || []);
  return next ? next.filter((n) => !prev.has(n)) : [];
}

let added = [];
if (input.tool_name === 'Bash') added = fromCommand(String(ti.command || ''));
else if (ti.file_path && path.basename(ti.file_path) === 'package.json') added = fromManifest(ti.file_path);

if (added.length) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'ask',
        permissionDecisionReason: `New dependency: ${added.join(', ')}. Is it needed, or does the code or platform already do this?`,
      },
    }),
  );
}
