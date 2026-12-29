// Draws the picture shown when a link is shared, from the start page's cards:
// pnpm build && pnpm preview & node scripts/social.mjs
import { chromium } from '@playwright/test';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
await page.goto('http://localhost:5183/');
await page.locator('.playing-card').first().waitFor();
await page.evaluate(async () => {
  const section = document.querySelector('main section');
  section.querySelector('p').textContent = 'An unofficial fan version, against bots or with friends';
  section.querySelector('h1').textContent = 'Five Crowns';
  section.querySelector('h1 ~ div').remove();
  document.body.replaceChildren(section);
  section.style.cssText =
    'width:1200px;height:630px;border-radius:0;display:flex;flex-direction:column-reverse;justify-content:center;gap:56px;text-align:center';
  section.querySelector('h1').style.fontSize = '104px';
  section.querySelector('p').style.cssText = 'font-size:32px;max-width:none;margin-top:12px';
  for (const [i, card] of [...section.querySelectorAll('button')].entries()) {
    card.style.marginLeft = i ? '-44px' : '0';
    card.firstElementChild.style.setProperty('width', '180px', 'important');
  }
  await document.fonts.ready;
});
await page.screenshot({ path: 'public/social.jpg', type: 'jpeg', quality: 82 });
await browser.close();
