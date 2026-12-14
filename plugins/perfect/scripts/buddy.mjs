// The companion: original characters whose face follows real session state.
import { BUDDY_FILE, readJSON } from './lib.mjs';

export const SPECIES = {
  bot: (e, m) => `[${e}${m}${e}]`,
  blob: (e, m) => `(${e}${m}${e})`,
  cat: (e, m) => `=${e}${m}${e}=`,
  owl: (e, m) => `{${e}${m}${e}}`,
  ghost: (e, m) => `⟨${e}${m}${e}⟩`,
};

// Two frames per mood: the status line alternates them for a tiny bit of motion.
const FACES = {
  hello: [['◕', 'ᴗ'], ['◕', 'ᴥ']],
  idle: [['•', 'ᴗ'], ['-', 'ᴗ']],
  thinking: [['ò', '_'], ['ó', '_']],
  working: [['•̀', 'ᴗ'], ['•́', 'ᴗ']],
  asking: [['°', 'o'], ['°', 'O']],
  proud: [['^', 'ᴗ'], ['^', '▽']],
  celebrating: [['★', '▽'], ['☆', 'ᴗ']],
  grumpy: [['ಠ', '_'], ['ಠ', '︿']],
  oops: [['×', '_'], ['⊙', '_']],
  sweating: [['°', '﹏'], ['ˆ', '﹏']],
  tidying: [['¬', '‿'], ['¬', '◡']],
  sleeping: [['-', 'ω'], ['˘', 'ω']],
  hyped: [['✧', '▽'], ['⚡', '▽']],
};

const MOOD_WORD = {
  hello: 'hey!', idle: 'ready', thinking: 'thinking', working: 'on it', asking: 'need you',
  proud: 'tests ok', celebrating: 'shipped!', grumpy: 'hmm…', oops: 'oops', sweating: 'ctx tight',
  tidying: 'tidying', sleeping: 'zzz', hyped: 'full power',
};

export function buddy() {
  return readJSON(BUDDY_FILE, { name: 'Nova', species: 'blob' });
}

export function level(xp = 0) {
  return Math.floor(Math.sqrt(xp / 20)) + 1;
}

/** Pick the mood to show: fresh events win, then derived signals (context, tier, idleness). */
export function resolveMood(state, { contextPct, tier, now = Date.now() }) {
  const age = now - (state.moodAt || 0);
  const transient = ['celebrating', 'grumpy', 'oops', 'proud', 'hello'];
  if (transient.includes(state.mood) && age < 45e3) return state.mood;
  if (state.waiting && state.mood === 'asking') return 'asking';
  if (contextPct >= 70) return 'sweating';
  if (state.busy || state.mood === 'thinking' || state.mood === 'working') return age < 120e3 ? state.mood : 'idle';
  if (state.moodAt && age > 30 * 60e3) return 'sleeping';
  if (tier === 'max') return 'hyped';
  return state.mood === 'tidying' && age < 30e3 ? 'tidying' : 'idle';
}

export function face(species, mood, frame) {
  const [eye, mouth] = (FACES[mood] || FACES.idle)[frame % 2];
  return (SPECIES[species] || SPECIES.blob)(eye, mouth);
}

export const moodWord = (mood) => MOOD_WORD[mood] || mood;
