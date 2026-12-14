#!/usr/bin/env node
// UserPromptSubmit: tells Claude about budget changes (once per change, ~20 tokens)
// and switches the clarify-first protocol to "investigate yourself" on request.
import { config, emitContext, readJSON, readStdinJSON, saveConfig, STATE_FILE } from './lib.mjs';
import { LEVELS, roles } from './modes.mjs';

const input = await readStdinJSON();
const notes = [];
const cfg = config();

if (cfg.announced === false && cfg.level != null) {
  const l = LEVELS[cfg.level];
  const r = roles(cfg.level);
  notes.push(
    `Budget level: ${l.name} (${cfg.levelReason || cfg.mode}). p-builder=${r.builder.join('/')}, ` +
      `p-critic=${r.critic.join('/')}. Apply the budget rules from CLAUDE.md.`,
  );
  saveConfig({ announced: true });
}

const prompt = String(input.prompt || '');
if (/\b(i )?(don'?t|do not) have (any )?more\b|\bfigure it out\b|\bno more (context|info)/i.test(prompt)) {
  notes.push('The user has no more context: investigate yourself, then state your assumptions in one line before acting.');
}

// Design feedback right after UI work → make sure it lands in the taste profile.
const state = readJSON(STATE_FILE, {});
const recentUi = state.lastUiAt && Date.now() - state.lastUiAt < 45 * 60e3;
const tasteWords =
  /\b(looks?|ugly|slop|cloudy|blurry|busy|clean|cramped|spacing|padding|colou?rs?|fonts?|contrast|shadow|gradient|rounded|consistent|vibe|love|like|hate|don'?t like|too (much|many|big|small|dark|light|bright))\b/i;
if (recentUi && tasteWords.test(prompt)) {
  notes.push('Design feedback on a preview: apply it, then record it in ~/.claude/perfect/taste.md per the ui-design skill (Taste memory).');
}

if (notes.length) emitContext('UserPromptSubmit', notes.join('\n'));
