// The site around the Composer: the entry with the Beta badge in header and footer, the project groups and cards,
// the teaser on the start page, the roadmap page, no external requests on the pages that link to it.
import { test } from '@playwright/test';
import { expect, watch } from './helpers.mjs';

/** @type {string[]} */
let problems = [];

test.beforeEach(async ({ page }) => {
  problems = [];
  watch(page, problems);
});

test.afterEach(() => {
  expect(problems, problems.join('\n')).toEqual([]);
});

test('header and footer of every page lead to the Composer, marked as beta', async ({ page }) => {
  for (const path of ['/', '/trl/', '/roadmap/', '/composer/format/']) {
    await page.goto(path);
    const nav = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Composer Beta' });
    await expect(nav).toHaveAttribute('href', '/composer/');
    await expect(page.getByRole('navigation', { name: 'Footer' }).getByRole('link', { name: 'Composer Beta' })).toHaveAttribute('href', '/composer/');
    // the licences of the site: code, texts and images, the logo (README, section Licences)
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Code MIT · Texts and images CC BY 4.0 · Logo all rights reserved' })).toHaveAttribute('href', 'https://github.com/open-space-hdl/open-space-hdl.github.io#licences');
  }
  // the current page is marked in the header
  await page.goto('/composer/');
  await page.waitForSelector('.cmp.is-ready');
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Composer Beta' })).toHaveAttribute('aria-current', 'page');
});

test('the start page carries the name of the site as its title, the other pages add their own', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Open Space HDL');
  await page.goto('/trl/');
  await expect(page).toHaveTitle('Technology readiness levels · Open Space HDL');
});

test('the start page groups the projects and shows every project exactly once', async ({ page }) => {
  // all projects of _data/projects.yml, as the Composer page embeds them
  await page.goto('/composer/');
  const all = JSON.parse((await page.locator('#cmp-projects').textContent()) ?? '[]').map((/** @type {{name: string}} */ p) => p.name);
  expect(all.length).toBeGreaterThan(0);

  await page.goto('/');
  const groups = page.locator('#projects .project-group');
  await expect(groups.getByRole('heading', { level: 3 })).toHaveText(['Interfaces & Protocols', 'Processing Modules', 'System Infrastructure', 'Building Blocks']);
  await expect(page.locator('#interfaces-protocols .card h4')).toHaveText(['OpenWire', 'OpenFibre', 'OpenRMAP', 'OpenSPP', 'OpenCAN', 'Open1553']);
  await expect(page.locator('#processing-modules .card h4')).toHaveText(['OpenCompact', 'OpenCrypto', 'OpenISP']);
  await expect(page.locator('#system-infrastructure .card h4')).toHaveText(['OpenDMA']);
  await expect(page.locator('#building-blocks .card h4')).toHaveText(['Open Logic FT']);
  // a project without a known group would be missing here
  const shown = (await page.locator('#projects .card h4').allTextContents()).map((s) => s.trim());
  expect([...shown].sort()).toEqual([...all].sort());
});

test('a project that is not public yet shows Coming soon and no links, a public one its TRL and links', async ({ page }) => {
  await page.goto('/');
  const soon = page.locator('#projects .card').filter({ has: page.locator('.badge', { hasText: 'Coming soon' }) });
  // every project of the family is public: no card shows Coming soon
  await expect(soon).toHaveCount(0);
  const mil = page.locator('#interfaces-protocols .card').filter({ has: page.locator('h4', { hasText: 'Open1553' }) });
  await expect(mil.locator('.badge', { hasText: 'Coming soon' })).toHaveCount(0);
  await expect(mil.locator('.trl')).toContainText('3');
  await expect(mil.getByRole('link', { name: 'Documentation' })).toHaveAttribute('href', '/open1553/');
  await expect(mil.getByRole('link', { name: 'Source on GitHub' })).toHaveAttribute('href', 'https://github.com/open-space-hdl/open1553');
  const dma = page.locator('#system-infrastructure .card');
  await expect(dma.locator('.trl')).toContainText('3');
  await expect(dma.getByRole('link', { name: 'Documentation' })).toHaveAttribute('href', '/opendma/');
  await expect(dma.getByRole('link', { name: 'Source on GitHub' })).toHaveAttribute('href', 'https://github.com/open-space-hdl/opendma');
  const can = page.locator('#interfaces-protocols .card').filter({ has: page.locator('h4', { hasText: 'OpenCAN' }) });
  await expect(can.locator('.trl')).toContainText('3');
  await expect(can.getByRole('link', { name: 'Documentation' })).toHaveAttribute('href', '/opencan/');
  await expect(can.getByRole('link', { name: 'Source on GitHub' })).toHaveAttribute('href', 'https://github.com/open-space-hdl/opencan');
  const isp = page.locator('#processing-modules .card').filter({ has: page.locator('h4', { hasText: 'OpenISP' }) });
  await expect(isp.locator('.trl')).toContainText('3');
  await expect(isp.getByRole('link', { name: 'Documentation' })).toHaveAttribute('href', '/openisp/');
  await expect(isp.getByRole('link', { name: 'Source on GitHub' })).toHaveAttribute('href', 'https://github.com/open-space-hdl/openisp');
  // the TRL page lists a released project at its level, linked to its documentation
  await page.goto('/trl/');
  const row = page.locator('.status-table tbody tr').filter({ hasText: 'OpenCAN' });
  await expect(row.locator('a.project-name')).toHaveAttribute('href', '/opencan/');
  await expect(row.locator('.trl-scale')).toHaveAttribute('aria-label', 'Level 3 of 9');
  const ispRow = page.locator('.status-table tbody tr').filter({ hasText: 'OpenISP' });
  await expect(ispRow.locator('a.project-name')).toHaveAttribute('href', '/openisp/');
  await expect(ispRow.locator('.trl-scale')).toHaveAttribute('aria-label', 'Level 3 of 9');
  // a project tested on hardware in a reference system
  const ofbRow = page.locator('.status-table tbody tr').filter({ hasText: 'OpenFibre' });
  await expect(ofbRow.locator('.trl-scale')).toHaveAttribute('aria-label', 'Level 4 of 9');
});

test('every project card has a tagline and a summary of one sentence', async ({ page }) => {
  // the rules of _data/projects.yml: the tagline names the standards, the summary is one sentence of 100 to 140 characters
  await page.goto('/');
  const cards = page.locator('#projects .card');
  const n = await cards.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    const card = cards.nth(i);
    const name = (await card.locator('h4').textContent())?.trim();
    expect((await card.locator('.card-tagline .nowrap').allTextContents()).length, `${name}: tagline`).toBeGreaterThan(0);
    const summary = ((await card.locator('.card-summary').textContent()) ?? '').trim();
    expect(summary, `${name}: one sentence`).toMatch(/^[A-Z][^.]*(\.\d[^.]*)*\.$/);
    expect(summary.length, `${name}: ${summary.length} characters`).toBeGreaterThanOrEqual(100);
    expect(summary.length, `${name}: ${summary.length} characters`).toBeLessThanOrEqual(140);
  }
});

test('the start page shows the Composer with a picture of the editor', async ({ page }) => {
  await page.goto('/');
  const teaser = page.locator('#composer');
  await expect(teaser.getByRole('heading', { level: 2 })).toHaveText('Compose an FPGA system from the cores');
  const img = teaser.locator('img');
  await img.scrollIntoViewIfNeeded();
  await expect.poll(() => img.evaluate((el) => /** @type {HTMLImageElement} */ (el).naturalWidth)).toBe(1680);
  await expect(img).toHaveAttribute('alt', /two clock domains/);
  await teaser.getByRole('link', { name: 'Open the Composer' }).click();
  await page.waitForSelector('.cmp.is-ready');
  await expect(page).toHaveURL(/\/composer\/$/);
});

test('the roadmap page is in the header of every page and on the TRL page, and links the roadmap of every project', async ({ page }) => {
  for (const path of ['/', '/trl/', '/composer/format/']) {
    await page.goto(path);
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Roadmap', exact: true })).toHaveAttribute('href', '/roadmap/');
  }
  await page.goto('/trl/');
  await page.getByRole('link', { name: 'family roadmap' }).click();
  await expect(page).toHaveURL(/\/roadmap\/$/);
  await expect(page).toHaveTitle('Roadmap · Open Space HDL');
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Roadmap', exact: true })).toHaveAttribute('aria-current', 'page');
  // the sections in their order, each reachable from the overview
  const titles = ['Hardware tests for TRL 4', 'CCSDS space link core', 'New Open Logic building blocks', 'Further cores', 'Reference systems and evaluation boards', 'Composer'];
  await expect(page.locator('.roadmap-section h2')).toHaveText(titles);
  const toc = page.getByRole('navigation', { name: 'Roadmap' }).getByRole('link');
  await expect(toc).toHaveCount(titles.length);
  for (let i = 0; i < titles.length; i++) {
    const target = await toc.nth(i).getAttribute('href');
    await expect(page.locator(`${target} h2`)).toHaveText(titles[i]);
  }
  // the roadmap of every core with a documentation site
  await expect(page.locator('.link-row a')).toHaveText(['OpenWire', 'OpenFibre', 'OpenRMAP', 'OpenSPP', 'OpenCAN', 'Open1553', 'OpenCompact', 'OpenCrypto', 'OpenISP', 'OpenDMA']);
  for (const a of await page.locator('.link-row a').all()) await expect(a).toHaveAttribute('href', /^\/[a-z0-9-]+\/docs\/roadmap\.html$/);
  // the overview states the state of every section; the building blocks of phase 1 of the space link core come next
  await expect(page.locator('.roadmap-toc .toc-state')).toHaveText(['In progress', 'Next', 'Next', 'In progress', 'Planned', 'Planned']);
  await expect(page.locator('.roadmap-section .eyebrow')).toHaveText(['In progress', 'Next', 'Next', 'In progress', 'Planned', 'Planned']);
  await expect(page.locator('.blocks-table .state-tag')).toHaveText(['Next', 'Next', 'Next', 'Planned', 'Planned', 'Planned', 'Done']);
  // the further cores: the one in progress, the released CAN core and image signal processing modules, then the
  // planned ones in their order
  await expect(page.locator('.cores-table td[data-label="Core"]')).toHaveText(['MIL-STD-1553B bus interface', 'CAN bus', 'Image signal processing', 'Routing switch', 'Lossless data compression', 'Time codes']);
  await expect(page.locator('.cores-table .state-tag')).toHaveText(['In progress', 'Done', 'Done', 'Planned', 'Planned', 'Planned']);
  // the on-board chain ends with the transfer frames of the new core before the transmitter
  await expect(page.locator('.chain .chain-step.is-new')).toContainText('Transfer frames');
  expect(await page.locator('main').textContent()).not.toContain(String.fromCharCode(0x2014));
});

test('the roadmap page fits a phone: no horizontal scrolling, tables stacked', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/roadmap/');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(page.locator('.roadmap-table thead').first()).toBeHidden();
});
