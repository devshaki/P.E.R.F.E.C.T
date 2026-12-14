// A saved interaction. Replay with: node .claude/ui-harness/shot.mjs --flow example
export default async function flow({ page, goto, capture }) {
  await goto('/home/rooms');
  await page.getByRole('button', { name: /new room/i }).click();
  await capture('new-room-dialog');
}
