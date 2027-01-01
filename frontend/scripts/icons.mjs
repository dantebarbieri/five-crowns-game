// Draws the app icons from public/favicon.svg: node scripts/icons.mjs
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const svg = readFileSync('public/favicon.svg', 'utf8');
const browser = await chromium.launch();
for (const [file, size, padding] of [
  ['icon-192.png', 192, 0],
  ['icon-512.png', 512, 0],
  // Maskable and Apple icons are cropped by the system, so they need full bleed.
  ['icon-maskable-512.png', 512, 0.1],
  ['apple-touch-icon.png', 180, 0.06],
]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  const background = padding ? '#4b2a6b' : 'transparent';
  await page.setContent(
    `<style>body{margin:0;background:${background}}svg{display:block;width:${size * (1 - 2 * padding)}px;margin:${size * padding}px}</style>${svg}`,
  );
  await page.screenshot({ path: `public/${file}`, omitBackground: true });
  await page.close();
}
await browser.close();
