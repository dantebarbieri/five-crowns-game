import { expect, test, type Page } from '@playwright/test';
import { BOTS, hand, openDeck, openSave, positionInRound, prepare, tracker, YOU } from './helpers';

const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    return el?.getAttribute('aria-label') ?? el?.textContent?.trim() ?? '';
  });

/**
 * Looks at the focus in every frame, and notes each control that lost it to nothing.
 * Tab does that too when it leaves the last control for the browser's own buttons, and
 * that is not a loss, so a Tab with no control focused since is left out.
 */
const watchFocus = (page: Page) =>
  page.evaluate(() => {
    const lost: string[] = [];
    Object.assign(window, { lost });
    let before = '';
    let leaving = false;
    addEventListener('keydown', (e) => (leaving = e.key === 'Tab'), true);
    addEventListener('focusin', () => (leaving = false), true);
    const look = () => {
      const el = document.activeElement;
      if (el && el !== document.body) {
        before = el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 40) ?? '';
      } else {
        if (before && !leaving) lost.push(before);
        before = '';
      }
      requestAnimationFrame(look);
    };
    look();
  });
const lostFocus = (page: Page) => page.evaluate(() => (window as unknown as { lost: string[] }).lost);

/** Press a key and wait until the page has been drawn again, as a person would see it. */
async function press(page: Page, key: string) {
  await page.keyboard.press(key);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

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
    test.setTimeout(300_000);
    await prepare(page, 'standard', [YOU, BOTS[0]]);
    await page.goto('./play');
    await expect(page.getByRole('heading', { name: 'New game' })).toBeVisible();
    await tabTo(page, /^Deal the first round$/);
    await press(page, 'Enter');
    await page.waitForURL(/\/play\/.+/);

    await watchFocus(page);
    const progress = tracker('by keyboard');

    const over = page.getByRole('button', { name: 'Play again' });
    const next = page.getByRole('button', { name: /^Deal round/ });
    const deck = openDeck(page);
    let grouped = false;
    while (!(await over.isVisible())) {
      if (await next.isVisible()) {
        await tabTo(page, /^Deal round/);
        await press(page, 'Enter');
        await expect(next).toBeHidden();
        continue;
      }
      if (!(await deck.count())) {
        await page.waitForTimeout(20);
        continue;
      }
      await tabTo(page, /^Deck/);
      await press(page, 'Enter');
      if (!grouped) {
        // Group three cards by hand once, then undo it.
        await tabTo(page, / of |^Joker/);
        for (let i = 0; i < 3; i += 1) {
          await press(page, 'Space');
          await press(page, 'ArrowRight');
        }
        await tabTo(page, /^Group$/);
        await press(page, 'Enter');
        await expect(hand(page).and(page.getByRole('button', { name: /, in / }))).toHaveCount(3);
        grouped = true;
      }
      await tabTo(page, /^Suggest melds$/);
      await press(page, 'Enter');
      await tabTo(page, /^(Discard the|Go out$|Lay down$)/);
      await press(page, 'Enter');
      await progress.turn(page);
    }
    await expect(page.getByRole('heading', { name: /wins?$|share the win/ })).toBeVisible();
    progress.done();
    expect(await lostFocus(page)).toEqual([]);
  });

  test('buttons that vanish or switch off do not lose the focus', async ({ page }) => {
    await page.goto('./simulator');
    await page.getByLabel(/^Games/).fill('100');
    await watchFocus(page);
    await tabTo(page, /^Run$/);
    await press(page, 'Enter');
    await expect.poll(() => focused(page)).toBe('Pause');
    await expect.poll(() => focused(page), { timeout: 30_000 }).toBe('Run');
    expect(await lostFocus(page)).toEqual([]);

    // A page that loads its code first, reached through a link that is gone by then.
    await page.goto('./');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await watchFocus(page);
    await tabTo(page, /^Learn the rules$/);
    await press(page, 'Enter');
    await expect(page.getByRole('heading', { name: 'How to play' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe('MAIN');
  });

  test('focus stays near the action, and moves in reading order', async ({ page }) => {
    await openSave(page, positionInRound('aunt_janet', [YOU, ...BOTS.slice(0, 3)], 6, 5));
    await hand(page).first().waitFor();
    // Loading a page starts at its top: the table comes before the hand, the hand before its tools.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await press(page, 'Tab');
    const order = await tabTo(page, /^Suggest melds$/);
    const at = (name: RegExp) => order.findIndex((s) => name.test(s));
    expect(at(/discard pile/)).toBeLessThan(at(/^Deck/));
    expect(at(/^Deck/)).toBeLessThan(at(/^8 of hearts/));

    await watchFocus(page);
    await tabTo(page, /^Deck/, 'Shift+Tab');
    await press(page, 'Enter');
    await expect(hand(page)).toHaveCount(9);
    // The deck is spent, but the keyboard has not left it.
    await expect(page.getByRole('button', { name: /^Deck/, disabled: true })).toBeFocused();
    await tabTo(page, / of /);
    await press(page, 'Space');
    await tabTo(page, /^Discard the/);
    await press(page, 'Enter');
    await expect(page.getByRole('group', { name: 'Your hand' })).toBeFocused();
    await page.waitForTimeout(500);
    expect(await lostFocus(page)).toEqual([]);
  });
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`text is readable and fits at twice the size, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.addInitScript(() => localStorage.setItem('five-crowns.settings', '{"speed":"instant"}'));
    for (const path of ['./', './play', './rules', './simulator', './online', './replay', 'game']) {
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
