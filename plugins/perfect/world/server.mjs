#!/usr/bin/env node
// Live World view: serves index.html and streams the zero-token event bus over SSE.
// Local only (127.0.0.1). Run: perfect world [classroom|pitcrew]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buddy } from '../scripts/buddy.mjs';
import { config, EVENTS_FILE, readJSON, STATE_FILE } from '../scripts/lib.mjs';
import { LEVELS, roles } from '../scripts/modes.mjs';
import { PALETTES } from '../scripts/palettes.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PERFECT_WORLD_PORT) || 4747;

function snapshot() {
  const cfg = config();
  const level = cfg.level ?? 3;
  return {
    world: cfg.world || 'classroom',
    palette: PALETTES[cfg.palette] || PALETTES.launch,
    buddy: buddy(),
    level: { ...LEVELS[level], roles: roles(level), reason: cfg.levelReason },
    state: readJSON(STATE_FILE, { agents: {} }),
    ctx: readJSON(STATE_FILE, {}).ctxPct ?? 0,
  };
}

function recentEvents(n = 40) {
  try {
    return fs.readFileSync(EVENTS_FILE, 'utf8').trim().split('\n').slice(-n).map((l) => JSON.parse(l));
  } catch {
    return [];
  }
}

const clients = new Set();
let offset = fs.existsSync(EVENTS_FILE) ? fs.statSync(EVENTS_FILE).size : 0;

fs.watchFile(EVENTS_FILE, { interval: 400 }, (curr) => {
  if (curr.size < offset) offset = 0; // file was trimmed
  if (curr.size === offset) return;
  const fd = fs.openSync(EVENTS_FILE, 'r');
  const buf = Buffer.alloc(curr.size - offset);
  fs.readSync(fd, buf, 0, buf.length, offset);
  fs.closeSync(fd);
  offset = curr.size;
  const events = buf.toString().trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const payload = `data: ${JSON.stringify({ events, snapshot: snapshot() })}\n\n`;
  for (const res of clients) res.write(payload);
});

const server = http.createServer((req, res) => {
  if (req.url === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write(`data: ${JSON.stringify({ events: recentEvents(), snapshot: snapshot(), initial: true })}\n\n`);
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  if (req.url === '/scene.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
    fs.createReadStream(path.join(HERE, 'scene.js')).pipe(res);
    return;
  }
  if (req.url === '/' || req.url.startsWith('/?')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    fs.createReadStream(path.join(HERE, 'index.html')).pipe(res);
    return;
  }
  res.writeHead(404).end();
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`World view (${snapshot().world}) → http://localhost:${PORT}   Ctrl+C to stop`);
});
