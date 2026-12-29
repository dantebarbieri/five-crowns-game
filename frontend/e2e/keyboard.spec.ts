import { expect, test, type Page } from '@playwright/test';
import { BOTS, hand, openSave, positionInRound, prepare, YOU } from './helpers';

const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    return el?.getAttribute('aria-label') ?? el?.textContent?.trim() ?? '';
  });

/** Tab until a control is reached, as someone without a mouse would. */
async function tabTo(page: Page, name: RegExp, key = 'Tab') {
  const passed: string[] = [];
  for (let i = 0; i < 60; i += 1) {
    const now = await focused(page);
    if (name.test(now)) return passed;
    passed.push(now);
    await page.keyboard.press(key);
  }
  throw new Error(`Tab never reached ${name}. It went through: ${passed.join(' | ')}`);
}

test.describe('without a mouse', () => {
  test.skip(({ hasTouch }) => hasTouch, 'desktop only');
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('a whole game, start to finish', async ({ page }) => {
    test.setTimeout(180_000);
    await prepare(page, 'standard', [YOU, BOTS[0]]);
    await page.goto('/play');
    await expect(page.getByRole('heading', { name: 'New game' })).toBeVisible();
    await tabTo(page, /^Deal the first round$/);
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/play\/.+/);

    const over = page.getByRole('button', { name: 'Play again' });
    const next = page.getByRole('button', { name: /^Deal round/ });
    const deck = page.getByRole('button', { name: /^Deck/ }).and(page.locator(':enabled'));
    let grouped = false;
    while (!(await over.isVisible())) {
      if (await next.isVisible()) {
        await tabTo(page, /^Deal round/);
        await page.keyboard.press('Enter');
        await expect(next).toBeHidden();
        continue;
      }
      if (!(await deck.count())) {
        await page.waitForTimeout(20);
        continue;
      }
      await tabTo(page, /^Deck/);
      await page.keyboard.press('Enter');
      if (!grouped) {
        // Group three cards by hand once, then undo it.
        await tabTo(page, / of |^Joker/);
        for (let i = 0; i < 3; i += 1) {
          await page.keyboard.press('Space');
          await page.keyboard.press('ArrowRight');
        }
        await tabTo(page, /^Group$/);
        await page.keyboard.press('Enter');
        await expect(hand(page).and(page.getByRole('button', { name: /, in / }))).toHaveCount(3);
        grouped = true;
      }
      await tabTo(page, /^Suggest melds$/);
      await page.keyboard.press('Enter');
      await tabTo(page, /^(Discard the|Go out$|Lay down$)/);
      await page.keyboard.press('Enter');
    }
    await expect(page.getByRole('heading', { name: /wins?$|share the win/ })).toBeVisible();
  });

  test('focus stays near the action, and moves in reading order', async ({ page }) => {
    await openSave(page, positionInRound('aunt_janet', [YOU, ...BOTS.slice(0, 3)], 6, 5));
    await hand(page).first().waitFor();
    // Loading a page starts at its top: the table comes before the hand, the hand before its tools.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press('Tab');
    const order = await tabTo(page, /^Suggest melds$/);
    const at = (name: RegExp) => order.findIndex((s) => name.test(s));
    expect(at(/discard pile/)).toBeLessThan(at(/^Deck/));
    expect(at(/^Deck/)).toBeLessThan(at(/^8 of hearts/));

    await deckThenDiscard(page);
    // The button is gone, so focus must not fall back to the top of the page.
    await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
  });
});

async function deckThenDiscard(page: Page) {
  await tabTo(page, /^Deck/, 'Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(hand(page)).toHaveCount(9);
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
  await tabTo(page, / of /);
  await page.keyboard.press('Space');
  await tabTo(page, /^Discard the/);
  await page.keyboard.press('Enter');
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`text is readable and fits at twice the size, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.addInitScript(() => localStorage.setItem('five-crowns.settings', '{"speed":"instant"}'));
    for (const path of ['/', '/play', '/rules', '/simulator', '/online', '/replay', 'game']) {
      if (path === 'game') await openSave(page, positionInRound('aunt_janet', [YOU, ...BOTS.slice(0, 3)], 6, 5));
      else await page.goto(path);
      await expect(page.locator('h1').first()).toBeAttached();
      const faint = await page.evaluate(CONTRAST);
      expect.soft(faint, `${path}: too little contrast`).toEqual([]);
      await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
      await page.waitForTimeout(200);
      const wide = await page.evaluate(() => {
        return document.documentElement.scrollWidth;
      });
      expect
        .soft(wide, `${path}: wider than the screen with large text`)
        .toBeLessThanOrEqual(page.viewportSize()!.width);
      await page.evaluate(() => (document.documentElement.style.fontSize = ''));
    }
  });
}

/** Text whose contrast with the solid color behind it is under 4.5 (3 for large text). */
const CONTRAST = () => {
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const rgba = (color: string) => {
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillStyle = color;
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const over = (top: number[], under: number[]) =>
    [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  const light = (c: number[]) => {
    const [r, g, b] = c
      .slice(0, 3)
      .map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const faint: string[] = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const text = walk.currentNode.textContent!.trim();
    const el = walk.currentNode.parentElement!;
    if (!text || el.closest('svg, script, style, option, [aria-hidden=true], .sr-only, :disabled')) continue;
    const box = el.getBoundingClientRect();
    if (box.width < 2 || box.height < 2 || !el.checkVisibility()) continue;
    const layers: number[][] = [];
    for (let at: HTMLElement | null = el; at; at = at.parentElement) {
      const color = rgba(getComputedStyle(at).backgroundColor);
      if (color[3] > 0) layers.push(color);
      if (color[3] === 1) break;
    }
    const behind = layers.reduceRight((under, top) => over(top, under), [255, 255, 255, 1]);
    const style = getComputedStyle(el);
    const ink = over(rgba(style.color), behind);
    const [a, b] = [light(ink), light(behind)].sort((x, y) => y - x);
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    const ratio = (a + 0.05) / (b + 0.05);
    if (ratio < (large ? 3 : 4.5)) faint.push(`${text.slice(0, 40)}: ${ratio.toFixed(2)}`);
  }
  return faint;
};
