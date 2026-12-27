#!/usr/bin/env node
// Builds docs/index.html from the real code (scene renderer, themes, budget ladder, buddy faces)
// so the tutorial can never drift from what is installed.   node docs/build.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.CLAUDE_CONFIG_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'perfect-docs-'));
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN = path.join(HERE, '..', 'plugins', 'perfect');
const { renderScene } = await import(path.join(PLUGIN, 'world', 'scene.js'));
const { LEVELS, roles } = await import(path.join(PLUGIN, 'scripts', 'modes.mjs'));
const { face } = await import(path.join(PLUGIN, 'scripts', 'buddy.mjs'));
const { PALETTES } = await import(path.join(PLUGIN, 'scripts', 'palettes.mjs'));

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const at = Date.now() - 1000;
const sampleJob = {
  goal: 'Add room filters to the rooms page (DTO + API + UI)',
  tasks: [
    { title: 'Add RoomFilterDto to panther-common', status: 'completed' },
    { title: 'Filter query in RoomManager service', status: 'completed' },
    { title: 'Wire filters into rooms.component', status: 'in_progress' },
    { title: 'Preview + taste check', status: 'pending' },
    { title: 'Review, test, ship', status: 'pending' },
  ],
};
const sampleHelpers = [
  { type: 'p-builder', model: 'sonnet', tool: 'Edit rooms.component.ts' },
  { type: 'p-builder', model: 'sonnet', tool: 'Write room-filter.dto.ts' },
  { type: 'p-builder', model: 'sonnet', tool: 'Edit rooms.service.ts' },
  { type: 'p-scout', model: 'haiku', tool: 'Grep libs/panther-common' },
  { type: 'p-critic', model: 'opus', tool: 'Read diff' },
];
const scene = (world) =>
  renderScene({ world, name: 'Nova', accent: '#ff5a00', mainModel: 'opusplan', lead: 'Agent · split plan', helpers: sampleHelpers, budget: 'steady', ctx: 42, job: sampleJob, edits: 9, moment: world === 'pitcrew' ? null : { kind: 'ship', at } });

const themes = fs.readdirSync(path.join(PLUGIN, 'themes')).map((f) => ({ slug: f.replace('.json', ''), ...JSON.parse(fs.readFileSync(path.join(PLUGIN, 'themes', f), 'utf8')) }));

const ladder = LEVELS.map((l, i) => {
  const r = roles(i);
  return `<div class="rung"><div class="rname"><b>${l.icon} ${l.name}</b></div>
    <div class="rbar"><i style="width:${((i + 1) / LEVELS.length) * 100}%"></i></div>
    <div class="rmodels"><span>main <b>${l.main.join(' · ')}</b></span><span>builder <b>${r.builder.join(' · ')}</b></span><span>critic <b>${r.critic.join(' · ')}</b></span></div></div>`;
}).join('');

const recipes = [
  ['Change a screen', 'add a status filter to the rooms page', ['Reads your taste profile and the screen\'s tokens', 'Builds it, screenshots it with the project harness', 'Shows you the preview and asks "looks good / tweak it"', 'Saves every piece of feedback to your taste profile']],
  ['Add an endpoint + DTO', 'add GET /rooms?status= to RoomManager', ['Scout finds where DTOs live (panther-common) and copies a sibling service', 'Guard asks you if a DTO lands anywhere else', 'Runs only the affected spec, then a two-stage review']],
  ['Big feature, cheap', 'build room filters end to end', ['Plans independent slices and shows you the plan', 'Parallel Sonnet builders, Haiku scouts and runners', 'Opus reviews twice: did it do what was asked, then is it clean']],
  ['Review and ship', 'ship it', ['Checks scope, then critic review and fixes', 'Tests, type check, lint (failures only)', 'Commits in your repo\'s message style; PR only when you ask']],
  ['Save tokens right now', 'go eco', ['Sonnet main at high effort, cheap Haiku helpers', 'Reviews and tests still run: quality floor stays', 'Say "go dynamic" to switch back']],
  ['New repo, first day', 'just start asking', ['Reads CLAUDE.md, DEEP_DIVE, DESIGN.md and graphify first', 'Haiku scouts map DTOs, services, UI library and tokens', 'Writes .claude/conventions.md and asks what it could not tell']],
];

const commands = [
  ['/perfect', 'Menu tailored to this repo, then 4 suggestions'],
  ['/perfect learn', 'Learn this repo\'s conventions into .claude/conventions.md'],
  ['/perfect ui <screen> <ask>', 'Design change → preview → your feedback → taste memory'],
  ['/perfect swarm <task>', 'Plan, parallel cheap builders, two-stage review'],
  ['/perfect review', 'Two-stage review of your diff'],
  ['/perfect ship', 'Review → test → commit in your style'],
  ['/perfect mode dynamic|eco|balanced|max', 'Switch the model/effort mode'],
  ['/perfect status', 'Budget level, why, and who runs on which model'],
  ['/perfect taste', 'What it learned about your design taste'],
  ['/perfect doctor', 'Check the install, offer fixes'],
  ['/perfect buddy', 'Name and species of your companion'],
  ['/perfect world', 'How to open the live World view'],
  ['perfect run -- <cmd>', 'Run anything, print only failures + summary'],
  ['perfect mode <mode>', 'Same as /perfect mode, from your terminal'],
  ['perfect world pitcrew', 'Live Pit Crew view at localhost:4747'],
  ['perfect palette <name>', 'Status line colours to match a theme'],
  ['perfect stats', 'Today: sessions, helpers, ships, catches'],
  ['perfect buddy name <n>', 'Rename your companion'],
  ['/world pitcrew  ·  /look <name>', 'Desktop app: full-window World dashboard, app-wide look'],
  ['./install.sh --uninstall', 'Remove everything except your taste and buddy'],
];

const moods = [['hello', 'session start'], ['thinking', 'reading your prompt'], ['working', 'a tool is running'], ['asking', 'waiting for you'], ['proud', 'tests passed'], ['celebrating', 'shipped'], ['grumpy', 'guard or slop caught'], ['sweating', 'context over 70%'], ['hyped', 'budget at plenty'], ['sleeping', 'idle 30 min']];

const themeCards = themes.map((t) => {
  const o = t.overrides;
  const light = t.base === 'light';
  const bg = light ? o.userMessageBackground : '#121212';
  const pal = PALETTES[t.slug] || PALETTES.launch;
  return `<figure class="theme">
    <div class="term" style="background:${light ? '#fbf9f5' : '#0f0f0f'};color:${o.text}">
      <div style="color:${o.claude}">✻ Claude</div>
      <div class="msg" style="background:${bg}">&gt; add a status filter to rooms</div>
      <div><span style="color:${o.success}">✓</span> Edit rooms.component.ts</div>
      <div style="color:${o.diffAddedWord ? o.success : o.text}">+ readonly status = input&lt;RoomStatus&gt;()</div>
      <div style="color:${o.error}">- status: any</div>
      <div class="sl" style="border-color:${o.promptBorder};color:${pal.muted}"><span style="color:${pal.accent}">(•ᴗ•) Nova</span> │ 🟢 ⚡steady │ <span style="color:${pal.info}">Opus ·high</span></div>
    </div>
    <figcaption><b>${esc(t.name)}</b><span>${t.base}</span><button class="copy" data-copy="perfect palette ${t.slug}">Copy palette command</button></figcaption>
  </figure>`;
}).join('');

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>P.E.R.F.E.C.T guide</title>
<meta name="claude:search" content="A guide to a Claude Code setup: one /perfect command, a dynamic model and effort budget, convention learning, a reusable UI preview harness, taste memory, quality hooks, six themes and a live companion. Readers learn the commands and everyday recipes. Dark page with an orange accent and illustrated pit crew and classroom scenes. Also called a cheat sheet, handbook or onboarding guide.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;600;700;800&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet">
<style>
:root{color-scheme:dark;--bg:#141413;--panel:#1b1b19;--raised:#22221f;--rule:#2c2b28;--ink:#ece9e2;--ink2:#c8c4ba;--muted:#928e85;--acc:#ff5a00;--ok:#3fbf6f;--warn:#f0b429;--bad:#e5484d}
*{box-sizing:border-box;min-width:0}
html{scroll-padding-top:72px;scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 "Hanken Grotesk",system-ui,"Segoe UI",sans-serif;overflow-x:clip}
code,pre,kbd,.mono{font-family:"JetBrains Mono",ui-monospace,Menlo,monospace}
code{font-size:.92em;background:var(--raised);padding:1px 6px;border-radius:5px;overflow-wrap:anywhere}
a{color:var(--acc)}
.band{padding:clamp(32px,5vw,72px) max(5vw,16px)}
.wrap{max-width:1240px;margin:0 auto}
nav{position:sticky;top:0;z-index:5;background:#141413ee;backdrop-filter:blur(8px);border-bottom:1px solid var(--rule)}
nav .wrap{display:flex;gap:4px;align-items:center;overflow-x:auto;padding:10px max(5vw,16px)}
nav b{margin-right:14px;white-space:nowrap}
nav a{flex:none;color:var(--ink2);text-decoration:none;padding:6px 10px;border-radius:7px;font-size:14px}
nav a:hover,nav a:focus-visible{background:var(--raised);color:var(--ink)}
h1{font-size:clamp(36px,5.4vw,56px);line-height:1.02;margin:0 0 14px;font-weight:800;letter-spacing:-.03em}
h2{font-size:clamp(28px,3.4vw,40px);line-height:1.05;margin:0 0 10px;font-weight:800;letter-spacing:-.02em}
h3{font-size:19px;margin:0 0 6px}
.lede{font-size:clamp(17px,1.6vw,20px);color:var(--ink2);max-width:62ch;margin:0 0 22px}
.hero{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:clamp(24px,4vw,56px);align-items:center}
.scene svg{width:100%;height:auto;display:block;border-radius:14px;box-shadow:0 0 0 1px var(--rule),0 30px 60px #0008}
.cmd{display:flex;align-items:center;gap:10px;background:#0c0c0b;border:1px solid var(--rule);border-radius:10px;padding:10px 10px 10px 14px;margin:8px 0}
.cmd code{background:none;padding:0;flex:1;color:var(--ink)}
button{font:inherit;cursor:pointer}
.copy{flex:none;background:var(--raised);color:var(--ink);border:1px solid var(--rule);border-radius:8px;padding:8px 12px;min-height:40px;font-size:14px}
.copy:hover{border-color:var(--acc)}.copy:focus-visible,button:focus-visible,a:focus-visible,input:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.copy.done{color:var(--ok)}
.status{margin-top:18px;background:#0c0c0b;border:1px solid var(--rule);border-radius:10px;padding:10px 14px;font-size:13px;color:var(--muted);overflow-x:auto;white-space:nowrap}
.status .a{color:var(--acc)}.status .i{color:#6fb3ff}.status .g{color:var(--ok)}
.steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;counter-reset:s}
.step{background:var(--panel);border-radius:14px;padding:20px}
.step::before{counter-increment:s;content:counter(s);display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:var(--acc);color:#141413;font-weight:800;margin-bottom:12px}
.step p{margin:4px 0 0;color:var(--ink2);font-size:15px}
.alt{background:var(--panel)}
.recipes{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:16px;margin-top:22px}
.recipe{background:var(--raised);border-radius:14px;padding:20px}
.recipe ol{margin:12px 0 0;padding-left:20px;color:var(--ink2);font-size:15px}
.recipe .cmd{margin:10px 0 0}
.two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(20px,4vw,48px);align-items:start}
.rung{display:grid;grid-template-columns:120px minmax(0,1fr);gap:4px 16px;padding:12px 0;border-bottom:1px solid var(--rule)}
.rbar{height:10px;border-radius:5px;background:var(--raised);align-self:center}.rbar i{display:block;height:100%;border-radius:5px;background:var(--acc)}
.rmodels{grid-column:2;display:flex;flex-wrap:wrap;gap:4px 18px;font-size:13px;color:var(--muted)}.rmodels b{color:var(--ink2);font-weight:600}
.examples{display:grid;gap:10px;margin-top:18px}
.ex{background:var(--raised);border-radius:12px;padding:14px 16px;font-size:15px}
.ex b{color:var(--acc)}
.flow{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0}
.flow span{background:var(--raised);border-radius:999px;padding:8px 14px;font-size:14px}
.flow span.k{background:var(--acc);color:#141413;font-weight:700}
ul.clean{padding-left:20px;color:var(--ink2)}ul.clean li{margin:6px 0}
.moods{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-top:14px}
.mood{background:var(--raised);border-radius:10px;padding:10px 12px;font-size:13px;color:var(--muted)}
.mood b{display:block;font:700 18px/1.3 "JetBrains Mono",monospace;color:var(--acc)}
.themes{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:18px;margin-top:22px}
.theme{margin:0;background:var(--raised);border-radius:14px;overflow:hidden}
.term{padding:14px;font:13px/1.7 "JetBrains Mono",monospace;min-height:190px}
.term .msg{border-radius:6px;padding:2px 8px;margin:4px 0}
.term .sl{border-top:1px solid;margin-top:8px;padding-top:6px;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.theme figcaption{display:flex;align-items:center;gap:10px;padding:12px 14px}
.theme figcaption span{color:var(--muted);font-size:13px;flex:1}
#q{width:100%;font:16px/1.4 inherit;background:#0c0c0b;color:var(--ink);border:1px solid var(--rule);border-radius:10px;padding:12px 14px;margin:14px 0}
table{width:100%;border-collapse:collapse}
td{padding:10px 8px;border-bottom:1px solid var(--rule);vertical-align:top;font-size:15px}
td:first-child{white-space:nowrap}
td:last-child{color:var(--ink2)}
.faq details{background:var(--raised);border-radius:12px;padding:14px 18px;margin:10px 0}
.faq summary{cursor:pointer;font-weight:700}
.faq p{color:var(--ink2);margin:10px 0 0}
footer{color:var(--muted);font-size:14px}
.note{color:var(--muted);font-size:13px;margin-top:8px}
@media(max-width:900px){.hero,.two{grid-template-columns:minmax(0,1fr)}.steps{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:520px){.steps{grid-template-columns:minmax(0,1fr)}.rung{grid-template-columns:minmax(0,1fr)}.rmodels{grid-column:1}td:first-child{white-space:normal}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
</style>
</head>
<body>
<nav><div class="wrap"><b>P.E.R.F.E.C.T</b>
<a href="#start">Start</a><a href="#recipes">Recipes</a><a href="#budget">Budget</a><a href="#learns">Learning</a><a href="#alive">Companion</a><a href="#themes">Themes</a><a href="#commands">Commands</a><a href="#help">Help</a></div></nav>

<header class="band"><div class="wrap hero">
  <div>
    <h1>Your Claude Code, tuned to you</h1>
    <p class="lede">Just ask in plain words: it picks plan, swarm, review or ship itself. A model and effort budget that follows your real usage, code that follows <em>your</em> project, previews that learn your taste, and a crew you can watch work.</p>
    <div class="cmd"><code>git clone https://github.com/devshaki/P.E.R.F.E.C.T ~/claude-setup</code><button class="copy" data-copy="git clone https://github.com/devshaki/P.E.R.F.E.C.T ~/claude-setup">Copy</button></div>
    <div class="cmd"><code>~/claude-setup/install.sh</code><button class="copy" data-copy="~/claude-setup/install.sh">Copy</button></div>
    <div class="status mono"><span class="a">(•̀ᴗ•́) Nova</span> Lv4 on it │ 🟢 ⚡steady │ <span class="i">Opus 5.6 ·high</span> │ <span class="g">▰▰▰▰</span>▱▱▱▱▱▱ 42% │ 5h 31% ⏱2h10 │ $1.84 │ ⎇ feat/filters │ 👥 5</div>
    <p class="note">That is the terminal status line: your buddy, budget level, model and effort, context, 5-hour window, cost, branch and helpers at work. In the desktop app a plain-words row sits above the prompt box: <code>🟢 Steady budget · Sonnet answering · Context 42% · 5-hour limit 31%, resets in 2h 10m · 3 of 5 steps done</code>. Zero tokens either way.</p>
  </div>
  <div class="scene">${scene('pitcrew')}</div>
</div></header>

<section class="band alt" id="start"><div class="wrap">
  <h2>Up and running in a minute</h2>
  <p class="lede">The installer backs up your settings first and only touches what it manages. Run it again any time to update.</p>
  <div class="steps">
    <div class="step"><h3>Install</h3><p>Clone and run <code>install.sh</code>. It adds this plugin, the official Angular skills, Impeccable, Taste, UI UX Pro Max, Context7, Playwright and TypeScript LSP.</p></div>
    <div class="step"><h3>Restart and check</h3><p>Restart Claude Code, then run <code>/perfect doctor</code>. Everything should be green; it offers to fix what isn't.</p></div>
    <div class="step"><h3>Pick a look</h3><p><code>/theme</code> → Launch, Panther, Midnight Neon, Desert, Paper or Mono Pro. In the desktop app: <code>/look launch</code>.</p></div>
    <div class="step"><h3>Teach it a repo</h3><p>Open a project and ask for anything: it learns the repo's conventions before its first change. From then on, code goes where your project puts it.</p></div>
  </div>
</div></section>

<section class="band" id="recipes"><div class="wrap">
  <h2>I want to…</h2>
  <p class="lede">You never need to remember a command: say it in plain words and the right skill loads. These are the shortcuts.</p>
  <div class="recipes">${recipes.map(([t, c, steps]) => `<div class="recipe"><h3>${esc(t)}</h3><div class="cmd"><code>${esc(c)}</code><button class="copy" data-copy="${esc(c)}">Copy</button></div><ol>${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></div>`).join('')}</div>
</div></section>

<section class="band alt" id="budget"><div class="wrap two">
  <div>
    <h2>A budget that reads your real usage</h2>
    <p class="lede">In <b>dynamic</b> mode the status line reads your 5-hour and weekly limits and compares how fast you <i>are</i> spending with how fast you <i>can</i>. It plans to leave about 15% of each window unspent, then picks a rung: models and effort for you and every helper. In the desktop app the open chat switches on its next message, with no restart and no <code>/model</code>.</p>
    <div class="examples">
      <div class="ex">30% used, 30 minutes to reset → <b>plenty</b>: use it or lose it, Opus at extra-high effort.</div>
      <div class="ex">50% used, 4 hours to go → <b>critical</b>: you burned too fast, so Sonnet does the work and reviews stay on.</div>
      <div class="ex">Weekly at 80% with 4 days left → capped at <b>tight</b>, so you aren't locked out on Thursday.</div>
    </div>
    <p class="note">Scouts and runners stay on Haiku at every rung, and the reviewer never drops below Sonnet: saving tokens never means shipping unreviewed work. Manual modes: <code>eco</code>, <code>balanced</code>, <code>max</code>. API-billing accounts report no limits, so dynamic stays at steady. The picker keeps showing the chat's own setting; the status row shows the model each request asks for. Careful and steady plan with Opus in new chats; an open chat runs them on Sonnet.</p>
  </div>
  <div>${ladder}</div>
</div></section>

<section class="band" id="learns"><div class="wrap two">
  <div>
    <h2>It follows your project, not its habits</h2>
    <div class="flow"><span class="k">/perfect learn</span><span>conventions.md</span><span>guard asks on misplaced files</span><span>your corrections saved</span></div>
    <ul class="clean">
      <li>DTOs, interfaces and enums go where your repo keeps them. In Panther that's <code>libs/panther-common</code>, not the service.</li>
      <li>A missing detail gets 1–4 multiple-choice questions with a recommendation. Say "I don't have more" and it investigates, stating its assumptions in one line.</li>
      <li>Correct it once ("DTOs go in common") and it writes that down for next time.</li>
    </ul>
  </div>
  <div>
    <h2>Previews that learn your taste</h2>
    <div class="flow"><span class="k">build</span><span>screenshot</span><span>you react</span><span>taste.md</span><span class="k">×3 = hard rule</span></div>
    <ul class="clean">
      <li>Every UI task ends with a preview from the project's reusable harness, which logs in once, mocks APIs and replays flows. No throwaway scripts.</li>
      <li>"Too cloudy", "colors are off", "love this spacing" become one-line rules in <code>~/.claude/perfect/taste.md</code>, read before every design.</li>
      <li>Say something three times and it becomes a hard rule the reviewer enforces. <code>/perfect taste</code> shows what it knows.</li>
    </ul>
  </div>
</div></section>

<section class="band alt"><div class="wrap">
  <h2>Quality gates that cost almost nothing</h2>
  <div class="recipes">
    <div class="recipe"><h3>After every edit</h3><ol><li>Your Prettier (if the project has a config) and ESLint on that one file</li><li>Slop scan: <code>any</code>, stray logs, TODOs, placeholders, commented-out code, skipped tests, silenced checks, empty catches, secrets</li><li>Silent when clean</li></ol></div>
    <div class="recipe"><h3>Before "done"</h3><ol><li>Done gate: changed code with no passing check or review is sent back once</li><li>Affected tests through <code>perfect run</code> (failures only)</li><li>Two-stage critic: spec, then quality and your taste rules</li><li>UI: a preview you have seen</li></ol></div>
    <div class="recipe"><h3>Design skills, picked per job</h3><ol><li>Impeccable for polish and audits</li><li>Taste for bold new screens (only at good/plenty budget)</li><li>UI UX Pro Max for brand-new design systems</li></ol></div>
  </div>
</div></section>

<section class="band" id="alive"><div class="wrap two">
  <div>
    <h2>A crew you can watch</h2>
    <p class="lede">Local hooks feed a live view of the job, so it costs zero tokens: the goal, step 3 of 5, what is running now, and which helper is on which model.</p>
    <ul class="clean">
      <li><b>Pit Crew</b>: tyre crews are builders, jacks are scouts, the release man is the reviewer. Tyre compound = budget, fuel = context left. A ship gets "GO GO GO".</li>
      <li><b>Classroom</b>: the teacher plans on the board, students build, the principal grades.</li>
      <li>Terminal: <code>perfect world pitcrew</code>. Desktop app: <code>/world pitcrew</code> opens a full-window dashboard: the scene on top, every step and each helper's live tool below. Escape returns to the chat.</li>
    </ul>
    <div class="moods">${moods.map(([m, why]) => `<div class="mood"><b>${esc(face('blob', m, 0))}</b>${esc(m)} · ${esc(why)}</div>`).join('')}</div>
    <p class="note">Rename it with <code>perfect buddy name Shaki</code>; species: blob, bot, cat, owl, ghost. It levels up as you ship.</p>
  </div>
  <div class="scene">${scene('classroom')}</div>
</div></section>

<section class="band alt" id="themes"><div class="wrap">
  <h2>Six looks, terminal and app</h2>
  <p class="lede">Pick in <code>/theme</code>; match the status line with the palette command; the desktop app follows with <code>/look &lt;name&gt;</code>.</p>
  <div class="themes">${themeCards}</div>
</div></section>

<section class="band" id="commands"><div class="wrap">
  <h2>Every command</h2>
  <label for="q" class="note">Filter</label>
  <input id="q" type="search" placeholder="Type to filter, e.g. ship, mode, taste" autocomplete="off">
  <div class="scroll"><table id="cmds"><tbody>${commands.map(([c, d]) => `<tr><td><code>${esc(c)}</code></td><td>${esc(d)}</td></tr>`).join('')}</tbody></table></div>
</div></section>

<section class="band alt faq" id="help"><div class="wrap">
  <h2>Help and switches</h2>
  <details><summary>Turn a feature off for one project</summary><p>Create <code>.claude/perfect.json</code> with any of <code>{"gate": false, "deps": false, "guard": false, "format": false, "lint": false, "slop": false, "taste": false}</code>.</p></details>
  <details><summary>The model didn't change after /perfect mode</summary><p>Helpers switch right away. In dynamic mode the desktop app also switches the open chat on its next message: the model picker still shows the old one, so look at the status row instead (<code>Sonnet answering</code>), which shows the model each request asks for. Manual modes (eco, balanced, max) and the terminal reach the main chat in the next session, or now with <code>/model</code>.</p></details>
  <details><summary>Dynamic mode says "no usage data"</summary><p>Usage limits are reported for Pro and Max subscriptions only. On API billing it holds the steady rung; pick a manual mode if you prefer.</p></details>
  <details><summary>The UI preview fails</summary><p>Check <code>.claude/ui-harness/config.json</code> (base URL, login selectors), run <code>npm install --prefix .claude/ui-harness</code>, and pass <code>--mock</code> when backends are down. The harness prints the error and a screenshot of where it stopped.</p></details>
  <details><summary>Add Superpowers</summary><p><code>./install.sh --with-superpowers</code>. It is heavier and opinionated, so it's off by default; the workflow skill already borrows its plan → subagent → two-stage review loop.</p></details>
  <details><summary>Uninstall</summary><p><code>./install.sh --uninstall</code> restores your status line and settings and removes the managed CLAUDE.md block and agents. Your taste profile and buddy stay.</p></details>
</div></section>

<footer class="band"><div class="wrap">Built from the code in this repository: <code>node docs/build.mjs</code> regenerates this page.</div></footer>

<script>
{
  for (const b of document.querySelectorAll('.copy')) {
    b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; b.classList.add('done'); }
      catch { b.textContent = 'Select and copy'; }
      setTimeout(() => { b.textContent = b.closest('figcaption') ? 'Copy palette command' : 'Copy'; b.classList.remove('done'); }, 1600);
    });
  }
  const q = document.getElementById('q');
  q.addEventListener('input', () => {
    const v = q.value.trim().toLowerCase();
    for (const r of document.querySelectorAll('#cmds tr')) r.hidden = v && !r.textContent.toLowerCase().includes(v);
  });
}
</script>
</body>
</html>
`;

fs.writeFileSync(path.join(HERE, 'index.html'), html);
console.log(`docs/index.html written (${(html.length / 1024).toFixed(0)} KB)`);
