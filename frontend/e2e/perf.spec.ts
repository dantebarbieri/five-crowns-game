import { expect, test } from '@playwright/test';
import { BOTS, hand, openSave, positionInRound, YOU } from './helpers';

/** Milliseconds between frames while the page is asked to repaint all of itself. */
const FRAMES = async (css: string) => {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
  const times: number[] = [];
  let last = performance.now();
  for (let i = 0; i < 24; i += 1) {
    // A change of color that nobody can see still repaints everything.
    document.body.style.opacity = i % 2 ? '1' : '0.999';
    await new Promise(requestAnimationFrame);
    const now = performance.now();
    times.push(now - last);
    last = now;
  }
  document.body.style.opacity = '';
  style.remove();
  return Math.round(times.sort((a, b) => a - b)[12]);
};

test('a table at rest does no work, and a move does little', async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('five-crowns.settings', '{"speed":"instant"}'));
  await openSave(page, positionInRound('aunt_janet', [YOU, ...BOTS], 11));
  await expect(hand(page)).toHaveCount(13);
  await page.waitForTimeout(1500);
  const rest = await page.evaluate(async () => {
    let changes = 0;
    const watch = new MutationObserver((list) => (changes += list.length));
    watch.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    await new Promise((resolve) => setTimeout(resolve, 1000));
    watch.disconnect();
    return { changes, animations: document.getAnimations().length };
  });
  expect(rest).toEqual({ changes: 0, animations: 0 });

  // Which effects a full repaint is spent on. Reported, not judged: machines differ.
  const frames: Record<string, number> = {};
  for (const [name, css] of [
    ['as it is', ''],
    ['no shadows', '* { box-shadow: none !important }'],
    ['with a filter on every card', '.playing-card { filter: brightness(1) }'],
    ['no card art', '.playing-card svg { display: none !important }'],
  ]) {
    frames[name] = await page.evaluate(FRAMES, css);
  }
  const move = await page.getByRole('button', { name: /^Deck/ }).evaluate((deck: HTMLElement) => {
    const start = performance.now();
    deck.click();
    void document.body.offsetHeight;
    return Math.round(performance.now() - start);
  });
  await expect(hand(page)).toHaveCount(14);
  console.log(`[${info.project.name}] frame ms ${JSON.stringify(frames)}, a draw blocks the page for ${move} ms`);
  expect(move).toBeLessThan(200);
});
