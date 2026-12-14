#!/usr/bin/env node
// Reusable UI harness: log in once, screenshot any route, replay saved flows, mock APIs.
// Reuse and extend this file; never write a throwaway harness.
//
//   node .claude/ui-harness/shot.mjs /home/rooms
//   node .claude/ui-harness/shot.mjs /home/rooms /home/devices --viewport 1280x800 --tag after
//   node .claude/ui-harness/shot.mjs --flow open-room-dialog --mock
//
// Prints one JSON line: { shots, consoleErrors, failedRequests }.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(fs.readFileSync(path.join(HERE, 'config.json'), 'utf8'));
const routesMap = fs.existsSync(path.join(HERE, 'routes.json'))
  ? JSON.parse(fs.readFileSync(path.join(HERE, 'routes.json'), 'utf8'))
  : {};

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? fallback : argv[i + 1];
};
const has = (name) => argv.includes(`--${name}`);
const flagValues = new Set(['viewport', 'tag', 'flow'].map((f) => flag(f)).filter(Boolean));
const routes = argv.filter((a) => !a.startsWith('--') && !flagValues.has(a));
const [width, height] = (flag('viewport', config.viewport || '1440x900')).split('x').map(Number);
const tag = flag('tag', '');
const flowName = flag('flow');

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error('playwright is missing: run `npm install` inside .claude/ui-harness (it has its own package.json).');
  process.exit(2);
}

const shotsDir = path.join(HERE, 'shots');
const statePath = path.join(HERE, '.auth', 'storage-state.json');
fs.mkdirSync(shotsDir, { recursive: true });
fs.mkdirSync(path.dirname(statePath), { recursive: true });

const browser = await chromium.launch(config.executablePath ? { executablePath: config.executablePath } : {});
const context = await browser.newContext({
  viewport: { width, height },
  deviceScaleFactor: 1,
  ignoreHTTPSErrors: true,
  storageState: fs.existsSync(statePath) ? statePath : undefined,
});
const page = await context.newPage();
page.setDefaultTimeout(10e3);

const consoleErrors = [];
const failedRequests = [];
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text().slice(0, 200)));
page.on('pageerror', (e) => consoleErrors.push(String(e).slice(0, 200)));
page.on('response', (r) => r.status() >= 400 && failedRequests.push(`${r.status()} ${r.request().method()} ${r.url()}`));

if (has('mock')) {
  for (const file of fs.readdirSync(path.join(HERE, 'mocks')).filter((f) => f.endsWith('.json'))) {
    for (const m of JSON.parse(fs.readFileSync(path.join(HERE, 'mocks', file), 'utf8'))) {
      await context.route(m.url, (route) =>
        route.fulfill({ status: m.status || 200, contentType: 'application/json', body: JSON.stringify(m.body ?? {}) }),
      );
    }
  }
}

const url = (route) => new URL(route, config.baseUrl).toString();

async function ensureLoggedIn(target) {
  if (!config.login) return;
  await page.goto(url(target), { waitUntil: 'networkidle' });
  if (!page.url().includes(config.login.path)) return;
  await page.goto(url(config.login.path), { waitUntil: 'networkidle' });
  for (const step of config.login.steps) {
    const value = step.env ? process.env[step.env] ?? step.value : step.value;
    if (step.fill) await page.fill(step.fill, value);
    if (step.click) await page.click(step.click);
  }
  await page.waitForURL((u) => !u.toString().includes(config.login.path), { timeout: 15e3 });
  await context.storageState({ path: statePath });
}

const shots = [];
async function capture(name) {
  const file = path.join(shotsDir, `${name}${tag ? `.${tag}` : ''}.png`);
  await page.screenshot({ path: file, fullPage: has('full') });
  shots.push(path.relative(process.cwd(), file));
}

const slug = (route) => route.replace(/^\/+|\/+$/g, '').replace(/[^a-z0-9]+/gi, '-') || 'root';

let error;
try {
  await ensureLoggedIn(routes[0] || config.home || '/');
  for (const route of routes) {
    const target = routesMap[route]?.path || route;
    await page.goto(url(target), { waitUntil: 'networkidle' });
    if (routesMap[route]?.waitFor) await page.waitForSelector(routesMap[route].waitFor, { timeout: 10e3 });
    await capture(slug(route));
  }
  if (flowName) {
    const flowFile = path.join(HERE, 'flows', `${flowName}.mjs`);
    const { default: flow } = await import(pathToFileURL(flowFile).href);
    await flow({ page, goto: (r) => page.goto(url(r), { waitUntil: 'networkidle' }), capture });
  }
} catch (e) {
  error = String(e.message || e).split('\n')[0];
  await capture('error').catch(() => {});
} finally {
  await browser.close();
}

console.log(
  JSON.stringify({
    ...(error && { error, url: page.url() }),
    shots,
    consoleErrors: [...new Set(consoleErrors)].slice(0, 10),
    failedRequests: [...new Set(failedRequests)].slice(0, 10),
  }),
);
process.exitCode = error ? 1 : 0;
