#!/usr/bin/env node
// SessionStart: a 1-3 line orientation. Everything else loads on demand.
import fs from 'node:fs';
import path from 'node:path';
import { config, emitContext, readStdinJSON } from './lib.mjs';
import { LEVELS } from './modes.mjs';

const input = await readStdinJSON();
if (input.source === 'compact') process.exit(0);
const projectDir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const cfg = config();
const lines = [`perfect: mode ${cfg.mode || 'balanced'}, budget level ${LEVELS[cfg.level ?? 3].name}.`];

const has = (rel) => fs.existsSync(path.join(projectDir, rel));
if (has('.git') || has('package.json')) {
  if (!has('.claude/conventions.md')) {
    lines.push('No .claude/conventions.md yet: before the first code change here, run the project-conventions skill yourself and say so in one line.');
  }
  if (has('graphify-out/graph.json')) lines.push('graphify graph present: use `graphify query` before grepping.');
}
emitContext('SessionStart', lines.join('\n'));
