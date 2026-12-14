// One renderer for the World, shared by the browser view (world/index.html) and the
// desktop pane (perfect-desk/hooks/scene.js is a copy; test/scene-sync checks they match).
// Pure function: state in, SVG string out. Vector, so text stays sharp at any size.

export const WORLDS = {
  classroom: { title: 'Classroom', lead: 'Teacher', crew: 'Student', critic: 'Principal', scout: 'Explorer', runner: 'Monitor', ship: 'A+', fail: 'F' },
  pitcrew: { title: 'Pit Crew', lead: 'Race engineer', crew: 'Tyre crew', critic: 'Release', scout: 'Jack', runner: 'Jack', ship: 'GO GO GO', fail: 'PENALTY' },
};

const MODEL_COLOR = { haiku: '#3fbf6f', sonnet: '#5aa9ff', opus: '#b67cff' };
const COMPOUND = {
  plenty: ['SOFT', '#e5484d'], good: ['SOFT', '#e5484d'], steady: ['MEDIUM', '#f0c419'],
  careful: ['MEDIUM', '#f0c419'], tight: ['HARD', '#f2f2f2'], critical: ['WET', '#3b82f6'],
};
const FONT = 'font-family="ui-sans-serif,system-ui,Segoe UI,sans-serif"';
const MONO = 'font-family="ui-monospace,SFMono-Regular,Menlo,monospace"';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const clip = (s, n) => (String(s ?? '').length > n ? String(s).slice(0, n - 1) + '…' : String(s ?? ''));

export function modelColor(model) {
  const key = Object.keys(MODEL_COLOR).find((m) => String(model ?? '').includes(m));
  return key ? MODEL_COLOR[key] : MODEL_COLOR.sonnet;
}

export function roleOf(type = '') {
  const t = type.toLowerCase();
  if (/critic|review/.test(t)) return 'critic';
  if (/runner/.test(t)) return 'runner';
  if (/scout|explore/.test(t)) return 'scout';
  return 'crew';
}

/** Overall job progress from Claude's own task list. */
export function jobSummary(job) {
  const tasks = job?.tasks || [];
  const done = tasks.filter((t) => t.status === 'completed').length;
  const current = tasks.find((t) => t.status === 'in_progress') || tasks.find((t) => t.status !== 'completed');
  return { goal: job?.goal || '', total: tasks.length, done, current: current?.title || '', pct: tasks.length ? done / tasks.length : 0 };
}

/** Apply one desktop-app task-list call (mcp__ccd_turn__update_plan) to the job's tasks. */
export function applyPlan(tasks, input) {
  let next = Array.isArray(input.items)
    ? input.items.map((t) => ({ title: String(t.content || '').slice(0, 70), status: t.status || 'pending' }))
    : tasks.map((t) => ({ ...t }));
  if (input.advance) {
    const i = next.findIndex((t) => t.status === 'in_progress');
    if (i !== -1) next[i].status = 'completed';
    const following = next.findIndex((t, j) => j > i && t.status === 'pending');
    if (following !== -1) next[following].status = 'in_progress';
  }
  for (const n of input.done || []) if (next[n - 1]) next[n - 1].status = 'completed';
  if (next[input.start - 1]) {
    next = next.map((t, j) => (j === input.start - 1 ? { ...t, status: 'in_progress' } : t.status === 'in_progress' ? { ...t, status: 'pending' } : t));
  }
  return next;
}

function progressBar(x, y, w, pct, color, h = 3.4) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="#ffffff22"/><rect x="${x}" y="${y}" width="${Math.max(h, w * pct)}" height="${h}" rx="${h / 2}" fill="${color}"/>`;
}

/** A two-line name card: who (colored) and what they are doing. Top-left anchored at (x - w/2, y). */
function card(x, y, title, color, line, w = 74) {
  const h = line ? 17 : 10;
  return `<g><rect x="${x - w / 2}" y="${y}" width="${w}" height="${h}" rx="3" fill="#000000b8"/>
    <rect x="${x - w / 2}" y="${y}" width="2" height="${h}" rx="1" fill="${color}"/>
    <text x="${x - w / 2 + 5}" y="${y + 6.6}" font-size="5.2" ${FONT} font-weight="700" fill="${color}">${esc(clip(title, Math.floor(w / 3)))}</text>
    ${line ? `<text x="${x - w / 2 + 5}" y="${y + 13.6}" font-size="5" ${MONO} fill="#f3f1ea">${esc(clip(line, Math.floor(w / 3.1)))}</text>` : ''}</g>`;
}

const bob = (busy, d = 0) =>
  busy ? `<animateTransform attributeName="transform" type="translate" values="0 0;0 -1.2;0 0" dur=".45s" begin="${d}s" repeatCount="indefinite"/>` : '';

// ---------- Classroom (front view) ----------
function student(x, y, color, busy, d) {
  return `<g>${bob(busy, d)}
    <ellipse cx="${x}" cy="${y + 1}" rx="7" ry="2" fill="#0002"/>
    <rect x="${x - 3.5}" y="${y - 6}" width="3" height="7" rx="1" fill="#33302b"/><rect x="${x + 0.5}" y="${y - 6}" width="3" height="7" rx="1" fill="#33302b"/>
    <rect x="${x - 6}" y="${y - 16}" width="12" height="11" rx="3" fill="${color}"/>
    <circle cx="${x}" cy="${y - 21}" r="5.2" fill="#f1c9a5"/><path d="M${x - 5.2} ${y - 22} a5.2 5.2 0 0 1 10.4 0z" fill="#5a3b22"/>
    <circle cx="${x - 1.9}" cy="${y - 20.5}" r=".75" fill="#1d1c1a"/><circle cx="${x + 1.9}" cy="${y - 20.5}" r=".75" fill="#1d1c1a"/></g>`;
}

function classroom(s) {
  const W = WORLDS.classroom;
  const seats = [[72, 118], [160, 118], [248, 118], [72, 166], [160, 166], [248, 166]];
  let o = `<rect width="320" height="180" fill="#ece5d3"/><rect y="74" width="320" height="106" fill="#c99d66"/>`;
  for (let y = 80; y < 180; y += 9) o += `<rect y="${y}" width="320" height=".6" fill="#b68a55"/>`;
  o += `<rect x="96" y="8" width="150" height="42" rx="2" fill="#5a3b22"/><rect x="99" y="11" width="144" height="36" fill="#23413a"/>
    <text x="105" y="20" font-size="6" ${MONO} fill="#dfeee4">${esc(clip(s.job.goal || 'waiting for a task', 38))}</text>
    ${progressBar(105, 25, 132, s.job.pct, '#9be15d')}
    <text x="105" y="38" font-size="5.2" ${MONO} fill="#a9c9b6">${s.job.total ? `${s.job.done}/${s.job.total} done · ▶ ${esc(clip(s.job.current, 30))}` : esc(clip(s.lead ? 'working: ' + s.lead : 'no plan yet', 44))}</text>
    <text x="105" y="45" font-size="4.4" ${MONO} fill="#7fa48f">budget ${esc(s.budget || '')} · ctx ${Math.round(s.ctx ?? 0)}% · ${s.edits || 0} edits</text>
    <rect x="276" y="30" width="30" height="44" fill="#8a5a35"/><circle cx="301" cy="54" r="1.4" fill="#f0b429"/>
`;
  for (const [x, y] of seats) o += `<rect x="${x - 17}" y="${y + 3}" width="34" height="4" rx="1" fill="#8a5a35"/><rect x="${x - 14}" y="${y + 7}" width="2" height="8" fill="#6b4428"/><rect x="${x + 12}" y="${y + 7}" width="2" height="8" fill="#6b4428"/>`;
  o += student(55, 66, s.accent, Boolean(s.lead), 0) + card(50, 12, `${s.name} · ${W.lead}`, s.accent, s.mainModel, 76);
  s.crew.forEach((h, i) => {
    const [x, y] = seats[i % seats.length];
    const c = modelColor(h.model);
    o += student(x, y, c, Boolean(h.tool), i * 0.07) + card(x, y - 46, `${W[roleOf(h.type)] || W.crew} · ${h.model || 'sonnet'}`, c, h.tool || h.task);
  });
  if (s.critic) {
    const c = modelColor(s.critic.model);
    o += student(291, 72, c, true, 0.2) + card(283, 8, `${W.critic} · ${s.critic.model || 'opus'}`, c, s.critic.tool || 'reviewing', 70);
  }
  return o + stamp(s, W, 212, 60);
}

// ---------- Pit Crew (top-down pit box) ----------
function crewTop(x, y, color, busy, d, facing = 0) {
  return `<g transform="translate(${x} ${y}) rotate(${facing})"><g>${bob(busy, d)}
    <ellipse cx="0" cy="1.2" rx="6.5" ry="4" fill="#0004"/>
    <rect x="-6" y="-3.2" width="12" height="6.4" rx="3" fill="${color}"/>
    <circle cx="0" cy="0" r="3.6" fill="#1b1b1b"/><rect x="-2.6" y="-1" width="5.2" height="2" rx="1" fill="${color}"/>
    ${busy ? '<rect x="5" y="-1" width="5" height="2" rx="1" fill="#9aa0a6"><animate attributeName="width" values="5;2;5" dur=".25s" repeatCount="indefinite"/></rect>' : ''}
  </g></g>`;
}

function car(compound, leaving) {
  const tyre = (x, y) => `<rect x="${x - 8}" y="${y - 5}" width="16" height="10" rx="3" fill="#141414"/><rect x="${x - 8}" y="${y - 1}" width="16" height="2" fill="${compound[1]}"/>`;
  const drive = leaving ? '<animateTransform attributeName="transform" type="translate" values="0 0;0 0;260 0" keyTimes="0;.3;1" dur="1.6s" fill="freeze"/>' : '';
  return `<g>${drive}
    ${tyre(118, 77)}${tyre(118, 113)}${tyre(206, 77)}${tyre(206, 113)}
    <path d="M104 89 L150 85 L200 87 L234 93 L234 97 L200 103 L150 105 L104 101 Z" fill="var(--accent,#ff5a00)"/>
    <path d="M150 85 L200 87 L200 89 L150 88Z" fill="#ffffff30"/>
    <rect x="96" y="80" width="9" height="30" rx="2" fill="#1f1f22"/><rect x="232" y="83" width="7" height="24" rx="2" fill="#1f1f22"/>
    <rect x="152" y="90" width="26" height="10" rx="5" fill="#111"/><circle cx="167" cy="95" r="3.2" fill="#f0f0f0"/>
    <path d="M160 88.5 q7 -4 14 0" stroke="#9aa0a6" stroke-width="1.3" fill="none"/></g>`;
}

function pitcrew(s) {
  const W = WORLDS.pitcrew;
  const compound = COMPOUND[s.budget] || COMPOUND.steady;
  const leaving = s.moment?.kind === 'ship' && s.momentFresh;
  const j = s.job;
  const trackX = 74, trackW = 222;
  let o = `<rect width="320" height="180" fill="#2a2c31"/><rect width="320" height="34" fill="#1c1d21"/>
    <rect x="6" y="5" width="58" height="25" rx="2" fill="#0c0d0f"/>
    <text x="35" y="13" font-size="4.8" ${FONT} font-weight="700" letter-spacing="1" text-anchor="middle" fill="#9aa0a6">LAP</text>
    <text x="35" y="26" font-size="11" ${MONO} font-weight="800" text-anchor="middle" fill="#f4f4f5">${j.total ? `${j.done}/${j.total}` : '–'}</text>
    <text x="${trackX}" y="11" font-size="5.8" ${FONT} font-weight="700" fill="#f4f4f5">${esc(clip(j.goal || 'Waiting in the garage for a task', 60))}</text>
    ${progressBar(trackX, 15, trackW, j.pct, 'var(--accent,#ff5a00)', 4)}
    <g transform="translate(${trackX + trackW * j.pct} 17)"><rect x="-4" y="-2.4" width="8" height="4.8" rx="1.5" fill="var(--accent,#ff5a00)" stroke="#fff" stroke-width=".6"/></g>
    ${[0, 1, 2, 3].map((r) => [0, 1].map((c) => `<rect x="${trackX + trackW + 3 + c * 2.4}" y="${13 + r * 2.4}" width="2.4" height="2.4" fill="${(r + c) % 2 ? '#111' : '#fff'}"/>`).join('')).join('')}
    <text x="${trackX}" y="29" font-size="5" ${MONO} fill="#c8c8c8">${j.total ? `▶ ${esc(clip(j.current || 'final checks', 52))}` : esc(clip(s.lead ? 'working: ' + s.lead : 'no plan yet: steps appear here', 60))}</text>
    <rect y="34" width="320" height="1.6" fill="#f0c419"/>
    <rect x="86" y="62" width="160" height="66" fill="none" stroke="#f0c419" stroke-width="1.2" stroke-dasharray="5 3"/>
    <text x="90" y="125" font-size="4.6" ${FONT} fill="#f0c41999" font-weight="700">BOX 1</text>`;
  for (let x = 0; x < 320; x += 16) o += `<rect x="${x}" y="148" width="8" height="1.2" fill="#ffffff22"/>`;
  o += car(compound, leaving);
  // Pit wall: race engineer + timing board (tyres = budget level, fuel = context left).
  o += `<rect y="152" width="320" height="28" fill="#17181b"/><rect y="152" width="320" height="1.6" fill="#3b3d43"/>
    <rect x="214" y="156" width="98" height="20" rx="2" fill="#0c0d0f"/>
    <text x="220" y="164" font-size="5.2" ${MONO} fill="#9be15d">TYRES ${compound[0]} · ${esc(s.budget || '')}</text>
    <rect x="220" y="168" width="62" height="3.5" rx="1" fill="#2a2c31"/><rect x="220" y="168" width="${Math.max(2, 62 * (1 - (s.ctx ?? 0) / 100))}" height="3.5" rx="1" fill="${(s.ctx ?? 0) > 75 ? '#e5484d' : '#f0c419'}"/>
    <text x="286" y="172" font-size="4.6" ${MONO} fill="#c8c8c8">FUEL</text>`;
  o += crewTop(30, 166, s.accent, Boolean(s.lead), 0, 180) + `<path d="M26 165 a4 4 0 0 1 8 0" stroke="#e8e8e8" stroke-width="1" fill="none"/>`;
  o += card(84, 157, `${s.name} · ${W.lead} · ${s.mainModel}`, s.accent, s.lead || 'on the radio', 96);
  // Builders take the four wheels; scouts and runners take the jacks.
  const wheels = [[118, 64, 90, 'up'], [206, 64, 90, 'up'], [118, 126, -90, 'down'], [206, 126, -90, 'down']];
  const jacks = [[78, 95, 0, 'Rear jack'], [244, 95, 180, 'Front jack']];
  const builders = s.crew.filter((h) => roleOf(h.type) === 'crew');
  const support = s.crew.filter((h) => roleOf(h.type) !== 'crew');
  builders.slice(0, 4).forEach((h, i) => {
    const [x, y, f, side] = wheels[i];
    const c = modelColor(h.model);
    o += crewTop(x, y, c, Boolean(h.tool), i * 0.06, f) + card(x, side === 'up' ? 38 : 131, `${W.crew} · ${h.model || 'sonnet'}`, c, h.tool || h.task, 82);
  });
  support.slice(0, 2).forEach((h, i) => {
    const [x, y, f, label] = jacks[i];
    const c = modelColor(h.model);
    o += crewTop(x, y, c, Boolean(h.tool), 0.1 + i * 0.05, f) + card(i ? 278 : 42, 84, `${label} · ${h.model || 'haiku'}`, c, h.tool || h.task, 66);
  });
  // Release (critic) with the lollipop: red = hold, green = go.
  const go = s.moment?.kind === 'ship' && s.momentFresh;
  if (s.critic || go) {
    const c = modelColor(s.critic?.model || 'opus');
    o += crewTop(262, 124, c, true, 0.1, 180) + `<line x1="262" y1="120" x2="262" y2="108" stroke="#ddd" stroke-width="1"/><circle cx="262" cy="105" r="5" fill="${go ? '#3fbf6f' : '#e5484d'}"/>`;
    o += card(288, 112, `${W.critic} · ${s.critic?.model || 'opus'}`, c, go ? 'GO' : s.critic?.tool || 'hold', 58);
  }
  return o + stamp(s, W);
}

function stamp(s, W, cx = 262, cy = 30) {
  if (!s.moment || !s.momentFresh) return '';
  const ok = s.moment.kind === 'ship';
  const color = ok ? '#3fbf6f' : '#e5484d';
  const text = ok ? W.ship : W.fail;
  const w = Math.max(44, text.length * 7.5 + 14);
  return `<g transform="rotate(-10 ${cx} ${cy})"><rect x="${cx - w / 2}" y="${cy - 10}" width="${w}" height="19" rx="3" fill="#000c" stroke="${color}" stroke-width="2"/>
    <text x="${cx}" y="${cy + 4}" font-size="11" ${FONT} font-weight="900" text-anchor="middle" fill="${color}">${esc(text)}</text>
    <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.08;.85;1" dur="4s" fill="freeze"/></g>`;
}

/**
 * @param {object} s
 * @param {'classroom'|'pitcrew'} s.world
 * @param {string} s.name buddy name
 * @param {string} s.accent theme accent color
 * @param {string} s.mainModel
 * @param {string} s.lead what the main agent is doing ('' when idle)
 * @param {Array<{type:string, model?:string, tool?:string, task?:string}>} s.helpers active helpers
 * @param {string} s.budget budget level name
 * @param {number} s.ctx context used, percent
 * @param {{kind:'ship'|'fail', at:number}|null} s.moment
 * @param {{goal:string, tasks:Array<{title:string,status:string}>}} [s.job] Claude's task list
 * @param {number} [s.edits]
 */
export function renderScene(s) {
  const helpers = s.helpers || [];
  const critic = helpers.find((h) => roleOf(h.type) === 'critic');
  const scene = {
    ...s,
    accent: s.accent || '#ff5a00',
    name: s.name || 'Nova',
    mainModel: s.mainModel || 'opus',
    critic,
    crew: helpers.filter((h) => h !== critic),
    momentFresh: Boolean(s.moment && Date.now() - s.moment.at < 4000),
    job: jobSummary(s.job),
  };
  const body = s.world === 'pitcrew' ? pitcrew(scene) : classroom(scene);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 320 180" style="--accent:${scene.accent}">${body}</svg>`;
}
