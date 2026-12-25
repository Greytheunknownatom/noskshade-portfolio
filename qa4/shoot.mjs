// QA ONLY: screenshots each harness page at 1280, 768 and 390 wide, opens and closes the phone menu, and reports
// sideways scrolling, stacked button pairs, axe accessibility problems and menu keyboard behaviour.
import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { writeFileSync, mkdirSync } from 'fs';
const base = 'http://localhost:3100/qa-harness/';
const views = ['opps', 'opp', 'clients', 'client'];
const widths = [1280, 768, 390];
mkdirSync('out', { recursive: true });
const report = [];
const browser = await chromium.launch();
for (const w of widths) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  for (const v of views) {
    await page.goto(base + v, { waitUntil: 'networkidle' });
    await page.screenshot({ path: `out/${v}-${w}.png`, fullPage: true });
    const info = await page.evaluate(() => {
      const sx = document.scrollingElement.scrollWidth > window.innerWidth + 1;
      const wide = [...document.querySelectorAll('main *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > window.innerWidth + 1 && getComputedStyle(e).position !== 'fixed'; })
        .filter((e) => !e.closest('[class*="views"],[class*="tabs"],[class*="states"]')).slice(0, 5).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 40)}`);
      const stacked = [...document.querySelectorAll('[class*="pairs"]')].filter((p) => p.children.length === 2 && Math.abs(p.children[0].getBoundingClientRect().top - p.children[1].getBoundingClientRect().top) > 4).length;
      return { sx, wide, stacked };
    });
    const axe = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa']).analyze();
    const bad = axe.violations.filter((x) => ['serious', 'critical'].includes(x.impact)).map((x) => `${x.id}(${x.nodes.length})`);
    report.push(`${v} @${w}: sideways scroll ${info.sx ? 'YES' : 'no'}; wide: ${info.wide.join(', ') || 'none'}; stacked 2-button pairs: ${info.stacked}; axe serious/critical: ${bad.join(' ') || 'none'}`);
    if (w < 900 && v === 'opps') try {
      const btn = page.getByRole('button', { name: 'Menu', exact: true });
      const visible = await btn.isVisible();
      await btn.click(); await page.waitForTimeout(350);
      await page.screenshot({ path: `out/menu-open-${w}.png` });
      const expanded = await btn.getAttribute('aria-expanded');
      const focusIn = await page.evaluate(() => !!document.activeElement?.closest('#admin-drawer'));
      const inert = await page.evaluate(() => document.getElementById('admin-main')?.hasAttribute('inert'));
      const axeMenu = await new AxeBuilder({ page }).include('#admin-drawer').analyze();
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      const back = await page.evaluate(() => document.activeElement?.textContent?.trim());
      const hidden = await page.locator('#admin-drawer').isHidden();
      await btn.click(); await page.waitForTimeout(300);
      await page.locator('#admin-drawer').getByRole('link', { name: 'Journal posts' }).click().catch(() => {});
      await page.waitForTimeout(800);
      report.push(`menu @${w}: button visible ${visible}; opens (aria-expanded=${expanded}); focus moves into menu ${focusIn}; page behind inert ${inert}; Escape closes ${hidden}; focus back on "${back}"; axe in menu: ${axeMenu.violations.filter((x) => ['serious', 'critical'].includes(x.impact)).map((x) => x.id).join(' ') || 'none'}`);
    } catch (e) { report.push(`menu @${w}: FAILED ${String(e.message).split('\n')[0]}`); await page.screenshot({ path: `out/menu-fail-${w}.png` }); }
    if (w >= 900 && v === 'opps') report.push(`desktop @${w}: Menu button hidden ${!(await page.getByRole('button', { name: 'Menu', exact: true }).isVisible())}; side menu visible ${await page.locator('aside[aria-label="Admin"]').isVisible()}`);
  }
  await ctx.close();
}
await browser.close();
writeFileSync('out/report.txt', report.join('\n') + '\n');
console.log(report.join('\n'));
