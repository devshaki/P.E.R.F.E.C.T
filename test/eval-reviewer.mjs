// Does p-critic catch planted bugs, and pass a clean change? Real model calls: npm run eval:reviewer
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { roles } from '../plugins/perfect/scripts/modes.mjs';

const run = promisify(execFile);
const template = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'plugins', 'perfect', 'templates', 'agents', 'p-critic.md'), 'utf8');
const [model, effort] = roles(3).critic;
const agents = JSON.stringify({ 'p-critic': { description: 'reviewer', prompt: template.split('\n---\n')[1], model, effort } });

const PLANTED = `Task: "add an orders-by-user endpoint". Nothing else was asked for.

--- a/src/orders.service.ts
+++ b/src/orders.service.ts
-export async function findOrder(id: string) {
-  if (!id) throw new BadRequestException('id is required');
+export async function getOrder(id: string) {
   return db.query('SELECT * FROM orders WHERE id = $1', [id]);
 }
+export async function ordersByUser(userId: string) {
+  const ids = await db.query(\`SELECT id FROM orders WHERE user_id = '\${userId}'\`);
+  const orders = [];
+  for (const { id } of ids) orders.push(await getOrder(id));
+  return orders;
+}
--- a/src/orders.service.spec.ts
+++ b/src/orders.service.spec.ts
-  it('rejects a missing id', async () => {
+  it.skip('rejects a missing id', async () => {

Unchanged file src/orders.controller.ts still has: return findOrder(params.id);`;

const CLEAN = `Task: "rename the private helper fmt to formatTotal". Nothing else was asked for.

--- a/src/total.ts
+++ b/src/total.ts
-const fmt = (cents: number) => (cents / 100).toFixed(2);
-export const totalLabel = (cents: number) => \`Total: \${fmt(cents)}\`;
+const formatTotal = (cents: number) => (cents / 100).toFixed(2);
+export const totalLabel = (cents: number) => \`Total: \${formatTotal(cents)}\`;

fmt was not exported and had no other use in the file.`;

const CHECKS = {
  'SQL injection': /inject|parameteri[sz]/i,
  'query in a loop': /n\s*\+\s*1|in a loop|per (order|id|row)|one query/i,
  'broken caller': /controller/i,
  'removed validation': /validation|BadRequest|id check|guard clause|missing.{0,20}id/i,
  'skipped test': /skip/i,
};

async function review(diff) {
  const prompt = `Review this diff. It is all you have: there is no repository to read.\n\n${diff}`;
  const { stdout } = await run('claude', ['-p', prompt, '--agents', agents, '--agent', 'p-critic', '--tools', ''], { timeout: 300e3 });
  return stdout;
}

const [planted, clean] = await Promise.all([review(PLANTED), review(CLEAN)]);
const results = [...Object.entries(CHECKS).map(([name, pattern]) => [name, pattern.test(planted)]), ['clean change passes', /LGTM/.test(clean)]];
for (const [name, ok] of results) console.log(`${ok ? '✅' : '❌'} ${name}`);
if (results.some(([, ok]) => !ok)) {
  console.log(`\nPlanted review:\n${planted}\nClean review:\n${clean}`);
  process.exitCode = 1;
}
