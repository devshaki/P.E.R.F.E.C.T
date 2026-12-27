// Model + effort modes.
//
// "dynamic" turns live subscription usage into a budget level (0..5) with zero tokens:
// the status line receives rate_limits.{five_hour,seven_day}.{used_percentage,resets_at}.
// It compares the rate you are allowed to spend for the rest of each window with the
// rate you have actually been spending, so "4h left but already heavy" reads as tight,
// and "30% used, 30m to reset" reads as plenty.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLAUDE_DIR, config, readJSON, saveConfig, SETTINGS_FILE, writeJSON } from './lib.mjs';

// Each level: main session model/effort, then role -> [model, effort].
// Scouts and runners stay cheap at every level; the critic never drops below Sonnet/medium
// (the quality floor), so saving tokens never means shipping unreviewed work.
export const LEVELS = [
  { name: 'critical', icon: '🔴', main: ['sonnet', 'medium'], builder: ['sonnet', 'low'], critic: ['sonnet', 'medium'] },
  { name: 'tight', icon: '🟠', main: ['sonnet', 'high'], builder: ['sonnet', 'medium'], critic: ['sonnet', 'high'] },
  { name: 'careful', icon: '🟡', main: ['opusplan', 'medium'], builder: ['sonnet', 'medium'], critic: ['opus', 'medium'] },
  { name: 'steady', icon: '🟢', main: ['opusplan', 'high'], builder: ['sonnet', 'high'], critic: ['opus', 'medium'] },
  { name: 'good', icon: '🔵', main: ['opus', 'high'], builder: ['sonnet', 'high'], critic: ['opus', 'high'] },
  { name: 'plenty', icon: '🟣', main: ['opus', 'xhigh'], builder: ['opus', 'high'], critic: ['opus', 'high'] },
];
const CHEAP = { scout: ['haiku', 'low'], runner: ['haiku', 'low'] };

export const MANUAL = { eco: 1, balanced: 3, max: 5 };
export const MODES = ['dynamic', ...Object.keys(MANUAL)];

const WINDOWS = { five_hour: 300, seven_day: 7 * 24 * 60 }; // minutes
const MIN_SAMPLE_MIN = 15; // do not trust a burn rate measured over less than this
// Never plan to spend the last slice of a window: a heavier level burns faster than the rate measured so far.
const RESERVE_PCT = 15;

function toMs(resetsAt) {
  if (typeof resetsAt === 'number') return resetsAt < 1e12 ? resetsAt * 1000 : resetsAt;
  return Date.parse(resetsAt);
}

/** Ratio of the spend rate still allowed to the spend rate so far. >1 = room to spare. */
function headroom(limit, windowMin, now) {
  if (!limit || typeof limit.used_percentage !== 'number' || !limit.resets_at) return null;
  const used = Math.min(100, Math.max(0, limit.used_percentage));
  const leftMin = Math.max(1, (toMs(limit.resets_at) - now) / 60e3);
  const elapsedMin = Math.max(MIN_SAMPLE_MIN, windowMin - leftMin);
  const spentRate = Math.max(used, 1) / elapsedMin;
  const allowedRate = Math.max(0, 100 - RESERVE_PCT - used) / leftMin;
  return { used, leftMin, ratio: allowedRate / spentRate };
}

const levelFromRatio = (r) => (r >= 3 ? 5 : r >= 1.8 ? 4 : r >= 1.1 ? 3 : r >= 0.8 ? 2 : r >= 0.5 ? 1 : 0);

/** Budget level 0..5 from rate limits, or null when the account reports none (API billing). */
export function budgetLevel(rateLimits, now = Date.now()) {
  const five = headroom(rateLimits?.five_hour, WINDOWS.five_hour, now);
  const week = headroom(rateLimits?.seven_day, WINDOWS.seven_day, now);
  if (!five && !week) return null;

  let level = five ? levelFromRatio(five.ratio) : 3;
  let reason = five ? `5h: ${Math.round(five.used)}% used, ${fmtMin(five.leftMin)} left` : 'no 5h data';

  if (five && five.leftMin <= 30 && five.used < 70) {
    level = 5;
    reason = `use it or lose it: ${Math.round(five.used)}% used, resets in ${fmtMin(five.leftMin)}`;
  }
  if (five && five.used >= 95) {
    level = 0;
    reason = `5h window nearly spent, resets in ${fmtMin(five.leftMin)}`;
  }
  if (week) {
    const cap = week.used >= 95 ? 0 : levelFromRatio(week.ratio) + 1; // weekly is a ceiling, with one step of slack
    if (cap < level) {
      level = cap;
      reason = `weekly ${Math.round(week.used)}% used, pacing for ${fmtMin(week.leftMin)}`;
    }
  }
  return { level, reason };
}

export function fmtMin(min) {
  if (min >= 1440) return `${Math.round(min / 1440)}d`;
  if (min >= 60) return `${Math.floor(min / 60)}h${String(Math.round(min % 60)).padStart(2, '0')}`;
  return `${Math.round(min)}m`;
}

const TEMPLATES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates', 'agents');

export function roles(level) {
  const l = LEVELS[level];
  return { ...CHEAP, builder: l.builder, critic: l.critic };
}

/** Render agent definitions into ~/.claude/agents with the level's models and effort. */
export function renderAgents(level) {
  const byRole = roles(level);
  const out = path.join(CLAUDE_DIR, 'agents');
  fs.mkdirSync(out, { recursive: true });
  for (const file of fs.readdirSync(TEMPLATES)) {
    const [model, effort] = byRole[file.replace(/^p-|\.md$/g, '')] || ['inherit', 'medium'];
    const body = fs
      .readFileSync(path.join(TEMPLATES, file), 'utf8')
      .replace('{{MODEL}}', model)
      .replace('{{EFFORT}}', effort);
    fs.writeFileSync(path.join(out, file), body);
  }
}

// Aliases, not model IDs, so the entries keep matching when a new Opus or Sonnet ships.
export const MAIN_MODELS = ['opus', 'sonnet'];

/** Write the level into settings: main model + effort, and defaults for ad-hoc subagents. */
export function applyLevel(level) {
  const l = LEVELS[level];
  renderAgents(level);
  const settings = readJSON(SETTINGS_FILE, {});
  settings.model = l.main[0];
  settings.effortLevel = l.main[1];
  // Claude Code ignores the key above in user settings from Opus 5.5 and Sonnet 5.5 on; those read modelSettings.
  settings.modelSettings = { ...settings.modelSettings };
  for (const model of MAIN_MODELS) {
    settings.modelSettings[model] = { ...settings.modelSettings[model], effortLevel: l.main[1] };
  }
  settings.env = {
    ...settings.env,
    CLAUDE_CODE_SUBAGENT_MODEL: l.builder[0],
    CLAUDE_CODE_SUBAGENT_EFFORT: l.builder[1],
  };
  writeJSON(SETTINGS_FILE, settings);
  // The desktop mod reads these to switch the running chat too (settings.json only reaches new ones).
  saveConfig({ mainModel: l.main[0], mainEffort: l.main[1] });
}

export function setMode(mode) {
  if (!MODES.includes(mode)) throw new Error(`Unknown mode "${mode}". Use one of: ${MODES.join(', ')}`);
  const level = mode === 'dynamic' ? config().level ?? 3 : MANUAL[mode];
  saveConfig({ mode, level, levelReason: mode === 'dynamic' ? 'waiting for usage data' : 'manual', announced: false });
  applyLevel(level);
  return level;
}

/**
 * Called by the status line. In dynamic mode, re-evaluates the budget and applies a new
 * level only after it has held for two consecutive ticks a minute apart (no flapping).
 */
export function tickDynamic(rateLimits, now = Date.now()) {
  const cfg = config();
  const current = cfg.level ?? 3;
  if (cfg.mode !== 'dynamic') return { level: current, reason: cfg.mode };

  const decision = budgetLevel(rateLimits, now) || { level: 3, reason: 'no usage data (API billing): steady' };
  if (decision.level === current) {
    if (cfg.pending !== undefined || cfg.levelReason !== decision.reason) {
      saveConfig({ pending: undefined, levelReason: decision.reason });
    }
    return decision;
  }
  if (cfg.pending !== decision.level || !cfg.pendingSince) {
    saveConfig({ pending: decision.level, pendingSince: now });
    return { level: current, reason: cfg.levelReason };
  }
  if (now - cfg.pendingSince < 60e3) return { level: current, reason: cfg.levelReason };

  saveConfig({ level: decision.level, levelReason: decision.reason, pending: undefined, announced: false });
  applyLevel(decision.level);
  return decision;
}
