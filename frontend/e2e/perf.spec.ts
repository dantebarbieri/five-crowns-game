import { expect, test } from '@playwright/test';
import { BOTS, DECKS, hand, openSave, positionInRound, settled, useDeck, YOU } from './helpers';

/** Milliseconds between frames while the page is asked to repaint all of itself. */
const FRAMES = async (css: string) => {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
  const times: number[] = [];
  let last = performance.now();
  for (let i = 0; i < 9; i += 1) {
    // A change of color that nobody can see still repaints everything.
    document.body.style.opacity = i % 2 ? '1' : '0.999';
    await new Promise(requestAnimationFrame);
    const now = performance.now();
    times.push(now - last);
    last = now;
  }
  document.body.style.opacity = '';
  style.remove();
  return Math.round(times.sort((a, b) => a - b)[4]);
};

for (const deck of DECKS) {
  test(`a table at rest does no work, and a move does little, ${deck}`, async ({ page }, info) => {
    await useDeck(page, deck);
    await page.addInitScript(() => localStorage.setItem('five-crowns.settings', '{"speed":"instant"}'));
    await openSave(page, positionInRound('aunt_janet', [YOU, ...BOTS], 11));
    await expect(hand(page)).toHaveCount(13);
    await settled(page);
    const rest = await page.evaluate(async () => {
      let changes = 0;
      const watch = new MutationObserver((list) => (changes += list.length));
      watch.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
      await new Promise((resolve) => setTimeout(resolve, 1000));
      watch.disconnect();
      return { changes, animations: document.getAnimations().length };
    });
    expect(rest).toEqual({ changes: 0, animations: 0 });

    // Reported, not judged: machines differ. Blurred shadows once made the first 635 ms in
    // WebKit on the CI runner, against 189 ms for the second.
    const repaint = await page.evaluate(FRAMES, '');
    const bare = await page.evaluate(FRAMES, '* { box-shadow: none !important }');
    const move = await page.getByRole('button', { name: /^Deck/ }).evaluate((deck: HTMLElement) => {
      const start = performance.now();
      deck.click();
      void document.body.offsetHeight;
      return Math.round(performance.now() - start);
    });
    await expect(hand(page)).toHaveCount(14);
    console.log(
      `[${info.project.name}] ${deck}: a full repaint takes ${repaint} ms, ${bare} ms without shadows, and a draw blocks the page for ${move} ms`,
    );
    expect(move).toBeLessThan(200);
  });
}
