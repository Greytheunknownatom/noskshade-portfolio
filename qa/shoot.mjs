// QA only (not shipped): renders Autopilot's real CSS around sample markup in Chromium, at phone, tablet and desktop.
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'fs';
const root = process.argv[2];
const css = ['src/app/admin/(panel)/autopilot/autopilot.module.css'].map((f) => readFileSync(`${root}/${f}`, 'utf8')).join('\n');
const admin = readFileSync(`${root}/src/app/admin/admin.module.css`, 'utf8').split('\n').filter((l) => /^\.(btn|ghost|small|main)\b/.test(l)).join('\n');
const fonts = [500, 600, 700, 800].map((w) => `@font-face{font-family:'Plus Jakarta Sans';font-weight:${w};src:url(file://${root}/public/fonts/plus-jakarta-sans-latin-${w}-normal.woff2) format('woff2')}`).join('\n');
const globals = `html,body{margin:0;background:#eef4fb;font-family:'Plus Jakarta Sans',sans-serif}a{color:#0ea5e9;text-decoration:none}a:hover{color:#0284c7}`;
mkdirSync('out', { recursive: true });
copyFileSync('card.png', 'out/card.png');
writeFileSync('out/mock.html', `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${fonts}\n${globals}\n${admin}\n${css}</style></head><body>${readFileSync('body.html', 'utf8')}</body></html>`);
const b = await chromium.launch();
const report = [];
for (const [w, h] of [[390, 844], [768, 1024], [1280, 900]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await p.goto(`file://${process.cwd()}/out/mock.html`); await p.waitForTimeout(300);
  await p.screenshot({ path: `out/w${w}.png`, fullPage: true });
  // Overlap check: in every button row, no two buttons may overlap, and none may stick out of its card.
  const r = await p.evaluate(() => {
    const out = [];
    document.querySelectorAll('.pairs, .actions, .chips, .views').forEach((row, i) => {
      const els = [...row.querySelectorAll('a, button, label')].filter((e) => e.getBoundingClientRect().width > 0);
      const card = row.closest('.card, .item, main');
      const cr = card.getBoundingClientRect();
      els.forEach((e, j) => {
        const a = e.getBoundingClientRect();
        if (!row.classList.contains('views') && (a.right > cr.right + 0.5 || a.left < cr.left - 0.5)) out.push(`row ${i} "${e.textContent}" sticks out of its card`);
        els.slice(j + 1).forEach((f) => { const c = f.getBoundingClientRect(); if (a.left < c.right - 0.5 && c.left < a.right - 0.5 && a.top < c.bottom - 0.5 && c.top < a.bottom - 0.5) out.push(`row ${i}: "${e.textContent}" overlaps "${f.textContent}"`); });
        if (a.height < 40 && matchMedia('(pointer: coarse)').matches) out.push(`"${e.textContent}" under 44px`);
      });
      if (row.classList.contains('pairs')) {
        const tops = new Map(); els.forEach((e) => { const t = Math.round(e.getBoundingClientRect().top); tops.set(t, [...(tops.get(t) || []), Math.round(e.getBoundingClientRect().height)]); });
        tops.forEach((hs, t) => { if (new Set(hs).size > 1) out.push(`row ${i} at ${t}: uneven heights ${hs}`); });
      }
    });
    if (document.documentElement.scrollWidth > innerWidth) out.push(`page scrolls sideways (${document.documentElement.scrollWidth} > ${innerWidth})`);
    return out;
  });
  report.push(`${w}px: ${r.length ? r.join('; ') : 'no overlaps, nothing sticks out, rows even'}`);
  await p.hover('#dl'); await p.waitForTimeout(250);
  const col = await p.$eval('#dl', (e) => getComputedStyle(e).color);
  report.push(`${w}px: download label colour on hover = ${col}`);
  await p.locator('#dl').screenshot({ path: `out/hover-${w}.png` });
  await p.close();
}
await b.close();
writeFileSync('out/report.txt', report.join('\n') + '\n');
console.log(report.join('\n'));
