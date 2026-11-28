// Smoke, SEO and accessibility checks. Run with: npm run build && npm run test:smoke
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const PAGES: [string, RegExp][] = [
  ['/', /Philip Nosike/], ['/work', /case studies/i], ['/services', /Noskshade/], ['/blog', /./],
  ['/about', /./], ['/contact', /./], ['/work/heatbud', /HeatBud/], ['/privacy', /Privacy/], ['/terms', /Terms/],
];

for (const [path, title] of PAGES) {
  test(`${path} loads with a title, description and share image`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page).toHaveTitle(title);
    await expect(page.locator('meta[name="description"]')).toHaveCount(1);
    await expect(page.locator('meta[property="og:image"]').first()).toHaveAttribute('content', /.+/);
  });
}

test('unknown pages return a real 404 page', async ({ page }) => {
  const res = await page.goto('/this-does-not-exist');
  expect(res?.status()).toBe(404);
  await expect(page.getByText('This page doesn’t exist')).toBeVisible();
});

test('sitemap, robots and structured data are in place', async ({ request, page }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).toContain('/work/heatbud');
  expect(sitemap).toContain('/privacy');
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toMatch(/Disallow: \/admin/);
  await page.goto('/work/heatbud');
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(blocks.some((b) => b.includes('"CreativeWork"'))).toBe(true);
  blocks.forEach((b) => expect(() => JSON.parse(b)).not.toThrow());
});

test('the admin is locked', async ({ page }) => {
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/login/);
});

test('the Services form refuses an empty brief', async ({ page }) => {
  await page.goto('/services?type=website#start');
  await expect(page.getByRole('button', { name: /Send my brief/ })).toBeVisible();
  await expect(page.getByLabel(/Your name/)).toHaveAttribute('required', '');
});

for (const path of ['/', '/services', '/blog', '/privacy']) {
  test(`${path} has no critical accessibility problems`, async ({ page }) => {
    await page.goto(path);
    const r = await new AxeBuilder({ page: page as any }).analyze();
    const critical = r.violations.filter((v) => v.impact === 'critical');
    expect(critical.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  });
}
