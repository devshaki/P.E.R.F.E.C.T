// Shared helpers for P.E.R.F.E.C.T scripts. Zero dependencies, Node >= 18.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const HOME = os.homedir();
export const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude');
export const STATE_DIR = path.join(CLAUDE_DIR, 'perfect');
export const EVENTS_FILE = path.join(STATE_DIR, 'events.jsonl');
export const STATE_FILE = path.join(STATE_DIR, 'state.json');
export const BUDDY_FILE = path.join(STATE_DIR, 'buddy.json');
export const CONFIG_FILE = path.join(STATE_DIR, 'config.json');
export const SETTINGS_FILE = path.join(CLAUDE_DIR, 'settings.json');

const MAX_EVENTS_BYTES = 512 * 1024;

export function readJSON(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

export function writeJSON(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

const LOCK_STALE_MS = 2000;

/**
 * Read-modify-write state.json under a lock. Hooks run as parallel processes
 * (SubagentStart and PostToolUse often land in the same millisecond), so a plain
 * read-then-write would drop one of the updates.
 */
export function updateState(change, fallback = {}) {
  const lock = `${STATE_FILE}.lock`;
  fs.mkdirSync(STATE_DIR, { recursive: true });
  for (;;) {
    try {
      fs.mkdirSync(lock);
      break;
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
    }
    let age = 0;
    try {
      age = Date.now() - fs.statSync(lock).mtimeMs;
    } catch {
      continue; // released between mkdir and stat: retry now
    }
    if (age > LOCK_STALE_MS) fs.rmSync(lock, { recursive: true, force: true });
    else Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
  }
  try {
    const next = change(readJSON(STATE_FILE, fallback));
    writeJSON(STATE_FILE, next);
    return next;
  } finally {
    fs.rmSync(lock, { recursive: true, force: true });
  }
}

export async function readStdinJSON() {
  if (process.stdin.isTTY) return {};
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function appendEvent(event) {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  try {
    if (fs.statSync(EVENTS_FILE).size > MAX_EVENTS_BYTES) {
      const lines = fs.readFileSync(EVENTS_FILE, 'utf8').trim().split('\n');
      fs.writeFileSync(EVENTS_FILE, lines.slice(-500).join('\n') + '\n');
    }
  } catch {
    // file does not exist yet
  }
  fs.appendFileSync(EVENTS_FILE, JSON.stringify({ t: Date.now(), ...event }) + '\n');
}

export function config() {
  return readJSON(CONFIG_FILE, { mode: 'balanced', companion: true, world: 'classroom' });
}

export function saveConfig(patch) {
  const next = { ...config(), ...patch };
  writeJSON(CONFIG_FILE, next);
  return next;
}

/** Per-project switches live in <project>/.claude/perfect.json, e.g. {"guard": false}. */
export function projectSwitches(projectDir) {
  if (!projectDir) return {};
  return readJSON(path.join(projectDir, '.claude', 'perfect.json'), {});
}

export function emitContext(hookEventName, text) {
  process.stdout.write(
    JSON.stringify({ hookSpecificOutput: { hookEventName, additionalContext: text } }),
  );
}
