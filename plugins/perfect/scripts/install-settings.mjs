#!/usr/bin/env node
// Applies or removes the global pieces of P.E.R.F.E.C.T: status line, managed CLAUDE.md
// block, rendered agents, state files. Called by install.sh; safe to run repeatedly.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUDDY_FILE, CLAUDE_DIR, config, readJSON, saveConfig, SETTINGS_FILE, STATE_DIR, writeJSON } from './lib.mjs';
import { MAIN_MODELS, setMode } from './modes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [action, repo] = process.argv.slice(2);
const CLAUDE_MD = path.join(CLAUDE_DIR, 'CLAUDE.md');
const BLOCK = /<!-- perfect:begin[\s\S]*?<!-- perfect:end -->\n?/;
const statusCommand = `node "${path.join(ROOT, 'scripts', 'statusline.mjs')}"`;

function backupSettings() {
  if (fs.existsSync(SETTINGS_FILE)) fs.copyFileSync(SETTINGS_FILE, `${SETTINGS_FILE}.perfect-backup`);
}

function apply() {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  backupSettings();

  const settings = readJSON(SETTINGS_FILE, {});
  if (settings.statusLine && !String(settings.statusLine.command).includes('statusline.mjs')) {
    saveConfig({ previousStatusLine: settings.statusLine });
  }
  settings.statusLine = { type: 'command', command: statusCommand, padding: 0, refreshInterval: 2 };
  // Ponytail's rules go only to the builder subagent.
  settings.env = { ...settings.env, PONYTAIL_SUBAGENT_MATCHER: 'p-builder' };
  writeJSON(SETTINGS_FILE, settings);

  const block = fs.readFileSync(path.join(ROOT, 'templates', 'CLAUDE.md'), 'utf8');
  const current = fs.existsSync(CLAUDE_MD) ? fs.readFileSync(CLAUDE_MD, 'utf8') : '';
  fs.writeFileSync(CLAUDE_MD, BLOCK.test(current) ? current.replace(BLOCK, block) : `${block}\n${current}`.trimEnd() + '\n');

  const taste = path.join(STATE_DIR, 'taste.md');
  if (!fs.existsSync(taste)) fs.copyFileSync(path.join(ROOT, 'templates', 'taste.md'), taste);
  if (!fs.existsSync(BUDDY_FILE)) writeJSON(BUDDY_FILE, { name: 'Nova', species: 'blob' });

  const cfg = config();
  saveConfig({ repo, palette: cfg.palette || 'launch', companion: cfg.companion ?? true, world: cfg.world || 'classroom' });
  const level = setMode(cfg.mode || 'dynamic');
  console.log(`  settings, CLAUDE.md block, agents (level ${level}) ✓`);
}

function remove() {
  backupSettings();
  const settings = readJSON(SETTINGS_FILE, {});
  if (String(settings.statusLine?.command || '').includes('statusline.mjs')) {
    const previous = config().previousStatusLine;
    if (previous) settings.statusLine = previous;
    else delete settings.statusLine;
  }
  if (settings.env) {
    delete settings.env.CLAUDE_CODE_SUBAGENT_MODEL;
    delete settings.env.CLAUDE_CODE_SUBAGENT_EFFORT;
    delete settings.env.PONYTAIL_SUBAGENT_MATCHER;
    if (!Object.keys(settings.env).length) delete settings.env;
  }
  if (settings.modelSettings) {
    for (const model of MAIN_MODELS) {
      delete settings.modelSettings[model]?.effortLevel;
      if (!Object.keys(settings.modelSettings[model] ?? {}).length) delete settings.modelSettings[model];
    }
    if (!Object.keys(settings.modelSettings).length) delete settings.modelSettings;
  }
  delete settings.effortLevel;
  delete settings.model;
  writeJSON(SETTINGS_FILE, settings);

  if (fs.existsSync(CLAUDE_MD)) fs.writeFileSync(CLAUDE_MD, fs.readFileSync(CLAUDE_MD, 'utf8').replace(BLOCK, ''));
  for (const role of ['scout', 'runner', 'builder', 'critic']) {
    fs.rmSync(path.join(CLAUDE_DIR, 'agents', `p-${role}.md`), { force: true });
  }
  console.log('  settings restored, CLAUDE.md block and agents removed ✓ (taste.md and buddy kept)');
}

if (action === 'apply') apply();
else if (action === 'remove') remove();
else {
  console.error('usage: install-settings.mjs apply <repo> | remove');
  process.exit(2);
}
