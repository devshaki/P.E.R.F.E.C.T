#!/usr/bin/env node
// Status line: companion + budget level + model/effort + context + limits + cost + branch.
// Runs locally on every refresh; costs zero model tokens.
import { execFileSync } from 'node:child_process';
import { buddy, face, level as buddyLevel, moodWord, resolveMood } from './buddy.mjs';
import { config, readJSON, readStdinJSON, STATE_FILE, writeJSON } from './lib.mjs';
import { fmtMin, LEVELS, tickDynamic } from './modes.mjs';
import { paint, PALETTES } from './palettes.mjs';

const input = await readStdinJSON();
const now = Date.now();
const decision = tickDynamic(input.rate_limits, now);
const cfg = config();
const pal = PALETTES[cfg.palette] || PALETTES.launch;

const ctxPct = Math.round(input.context_window?.used_percentage ?? 0);
const state = readJSON(STATE_FILE, { agents: {} });
if (state.ctxPct !== ctxPct) writeJSON(STATE_FILE, { ...state, ctxPct });
const lvl = LEVELS[decision.level ?? cfg.level ?? 3];
const segments = [];

// 1. Companion
if (cfg.companion !== false) {
  const b = buddy();
  const mood = resolveMood(state, { contextPct: ctxPct, tier: lvl.name === 'plenty' ? 'max' : '', now });
  const frame = Math.floor(now / 2000);
  const moodColor =
    { grumpy: pal.bad, oops: pal.bad, sweating: pal.warn, asking: pal.warn, celebrating: pal.ok, proud: pal.ok }[mood] ||
    pal.accent;
  segments.push(
    `${paint(moodColor, face(b.species, mood, frame))} ${paint(pal.text, b.name)}` +
      `${paint(pal.muted, ` Lv${buddyLevel(state.xp)}`)} ${paint(moodColor, moodWord(mood))}`,
  );
}

// 2. Budget level and mode
const modeLabel = cfg.mode === 'balanced' || !cfg.mode ? 'balanced' : cfg.mode === 'dynamic' ? `⚡${lvl.name}` : cfg.mode;
segments.push(`${lvl.icon} ${paint(pal.text, modeLabel)}`);

// 3. Model + effort actually running
const model = (input.model?.display_name || '').replace(/^Claude /, '');
const effort = input.effort?.level;
segments.push(paint(pal.info, model + (effort ? ` ·${effort}` : '')));

// 4. Context bar
const filled = Math.min(10, Math.round(ctxPct / 10));
const ctxColor = ctxPct >= 80 ? pal.bad : ctxPct >= 60 ? pal.warn : pal.ok;
segments.push(
  `${paint(ctxColor, '▰'.repeat(filled))}${paint(pal.muted, '▱'.repeat(10 - filled))} ${paint(ctxColor, `${ctxPct}%`)}`,
);

// 5. Subscription window
const five = input.rate_limits?.five_hour;
if (five?.used_percentage != null) {
  const raw = five.resets_at;
  const resets = typeof raw === 'number' ? (raw < 1e12 ? raw * 1000 : raw) : Date.parse(raw);
  const used = Math.round(five.used_percentage);
  const color = used >= 80 ? pal.bad : used >= 60 ? pal.warn : pal.muted;
  segments.push(paint(color, `5h ${used}% ⏱${fmtMin(Math.max(0, (resets - now) / 60e3))}`));
}

// 6. Cost
const cost = input.cost?.total_cost_usd;
if (cost) segments.push(paint(pal.muted, `$${cost.toFixed(2)}`));

// 7. Branch
try {
  const dir = input.workspace?.current_dir || input.cwd || '.';
  const branch = execFileSync('git', ['-C', dir, 'branch', '--show-current'], {
    stdio: ['ignore', 'pipe', 'ignore'],
    timeout: 500,
  })
    .toString()
    .trim();
  if (branch) segments.push(paint(pal.muted, `⎇ ${branch}`));
} catch {
  // not a git repository
}

// 8. Helpers at work
const helpers = Object.keys(state.agents || {}).length;
if (helpers) segments.push(paint(pal.accent, `👥 ${helpers}`));

// Fit the terminal: drop optional segments (cost, branch first) when narrow.
const width = Number(process.env.COLUMNS) || 160;
const visible = (parts) => parts.join(' │ ').replace(/\x1b\[[0-9;]*m/g, '').length;
while (segments.length > 4 && visible(segments) > width - 4) segments.splice(segments.length - 2, 1);
process.stdout.write(segments.join(paint(pal.muted, ' │ ')));
