import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const APP_URL = pathToFileURL(`${process.cwd()}/b4l-planner/index.html`).href;
const SOURCE = readFileSync('b4l-planner/data.js', 'utf8');
const EVENTS = JSON.parse(SOURCE.match(/window\.B4L_EVENTS = (\[[\s\S]*\]);/)[1]);
const DAYS = [...new Set(EVENTS.map((event) => event.day))];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
});

test('renders every day through the last event', async ({ page }) => {
  await page.goto(APP_URL);

  for (const day of DAYS) {
    const dayEvents = EVENTS.filter((event) => event.day === day);
    const stageCount = new Set(dayEvents.map((event) => event.stage)).size;
    const lastEvent = dayEvents.reduce((latest, event) =>
      event.endMin > latest.endMin ? event : latest,
    );

    await page.getByRole('button', { name: day }).click();
    await expect(page.locator('#lineupCount')).toHaveText(`${dayEvents.length} / ${dayEvents.length} setu`);
    await expect(page.locator('.stage-column')).toHaveCount(stageCount);
    await expect(page.locator('.timeline-event')).toHaveCount(dayEvents.length);
    await expect(page.locator('.search-panel .event-row')).toHaveCount(dayEvents.length);
    await expect(page.locator('.search-panel .event-row').filter({ hasText: lastEvent.artist })).toHaveCount(1);
  }
});

test('saves from the timetable and filters the lineup', async ({ page }) => {
  await page.goto(APP_URL);

  await page.locator('.timeline-event').first().click();
  await expect(page.locator('#savedCount')).toHaveText('1 ulozeno');
  await expect(page.locator('.timeline-event.saved')).toHaveCount(1);
  await expect(page.locator('.planner-panel .event-row')).toHaveCount(1);

  await page.locator('#searchInput').fill('Calvin');
  await expect(page.locator('#lineupCount')).toHaveText('1 / 123 setu');
  await expect(page.locator('.timeline-event')).toHaveCount(1);
  await expect(page.locator('.search-panel .event-row')).toHaveCount(1);
  await expect(page.locator('.search-panel .event-row').filter({ hasText: 'CALVIN HARRIS' })).toHaveCount(1);
});

test('shows the plan page with active day and orange conflicts', async ({ page }) => {
  await page.goto(APP_URL);

  await page.locator('.timeline-event').filter({ hasText: 'A LITTLE SOUND' }).click();
  await page.locator('.timeline-event').filter({ hasText: 'DEPHZAC' }).click();

  await expect(page.locator('.timeline-event.saved.conflict')).toHaveCount(2);

  await page.getByRole('button', { name: 'Muj plan' }).click();

  await expect(page.locator('#planView')).toBeVisible();
  await expect(page.locator('#lineupView')).toBeHidden();
  await expect(page.locator('.plan-day-tab.active')).toHaveText('Středa 1. 7.');
  await expect(page.locator('#planDayTitle')).toHaveText('Středa 1. 7.');
  await expect(page.locator('.manual-panel')).toHaveCount(0);
  await expect(page.locator('.conflict-note')).toHaveCount(0);
  await expect(page.locator('.schedule-cluster')).toHaveCount(1);
  await expect(page.locator('.schedule-cluster .event-row.conflict')).toHaveCount(2);

  const boxes = await page.locator('.schedule-cluster .event-row.conflict').evaluateAll((nodes) =>
    nodes.map((node) => {
      const box = node.getBoundingClientRect();
      return {
        left: box.left,
        top: box.top,
      };
    }),
  );

  expect(Math.abs(boxes[0].top - boxes[1].top)).toBeLessThan(4);
  expect(boxes[1].left).toBeGreaterThan(boxes[0].left);
});

test('scrolls the timetable with the stage slider', async ({ page }) => {
  await page.goto(APP_URL);

  await expect(page.locator('#stageScrollRange')).toBeVisible();

  const max = Number(await page.locator('#stageScrollRange').getAttribute('max'));
  expect(max).toBeGreaterThan(0);

  await page.locator('#stageScrollRange').evaluate((input) => {
    input.value = input.max;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

  const scrollLeft = await page.locator('.timetable-scroll').evaluate((element) => element.scrollLeft);
  expect(scrollLeft).toBeGreaterThan(0);
});

test('keeps the mobile layout inside the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto(APP_URL);

  const bodyWidth = await page.evaluate(() => document.body.scrollWidth);
  expect(bodyWidth).toBeLessThanOrEqual(390);
  await expect(page.locator('.timetable-scroll')).toBeVisible();
});
