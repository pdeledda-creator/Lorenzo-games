import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';

const chrome = process.env.CHROME_PATH ?? ['/usr/bin/chromium', '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const args = process.env.RCA_SOFTWARE_GL ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [];
const browser = await chromium.launch({ executablePath: chrome, args });
try {
  const page = await browser.newPage({
    isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3,
  });
  page.setDefaultTimeout(60_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(process.env.RCA_TEST_URL ?? 'http://127.0.0.1:3000/');
  await page.locator('#loading').waitFor({ state: 'hidden' });
  await page.locator('#play').tap();
  await page.locator('#start-match').tap();
  await page.getByRole('heading', { name: 'Ruota il dispositivo' }).waitFor();
  assert.equal(await page.locator('#clock').innerText(), '3:00');
  await page.waitForTimeout(1150);
  assert.equal(await page.locator('#clock').innerText(), '3:00');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.locator('#rotate-phone').waitFor({ state: 'hidden' });
  await page.locator('#touch-controls').waitFor();
  await page.locator('#control-guide').waitFor({ state: 'hidden' });
  for (const viewport of [{ width: 667, height: 320 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport);
    const [camera, meter, joystick, actions, driftButton] = await Promise.all(
      ['#camera-mode', '.boost', '#touch-steering', '.touch-actions', '#touch-roll'].map(selector => page.locator(selector).boundingBox()),
    );
    for (const id of ['touch-board', 'pause', 'touch-camera', 'touch-jump', 'touch-boost', 'touch-roll']) {
      const button = await page.locator('#' + id).boundingBox();
      assert.ok(button.width >= 48 && button.height >= 48, id + ' deve misurare almeno 48 × 48');
    }
    assert.ok(camera.x >= 0 && camera.x + camera.width < viewport.width / 3);
    assert.ok(meter.x > viewport.width * 2 / 3 && meter.x + meter.width <= viewport.width);
    assert.ok(camera.y + camera.height < joystick.y);
    assert.ok(meter.y + meter.height < actions.y);
    assert.ok(driftButton.x > joystick.x + joystick.width && driftButton.x + driftButton.width < viewport.width / 2);
    assert.ok(Math.abs(driftButton.y + driftButton.height - joystick.y - joystick.height) < 1);
  }

  const cdp = await page.context().newCDPSession(page);
  const point = async (selector, id, dy = 0) => {
    const box = await page.locator(selector).boundingBox();
    return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2 + dy), id };
  };
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  for (const selector of ['#touch-steering', '#touch-jump', '#touch-boost', '#touch-board', '#pause']) {
    const box = await page.locator(selector).boundingBox();
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 845 && box.y + box.height <= 391);
  }
  const stick = await point('#touch-steering', 1, -34);
  const turbo = await point('#touch-boost', 2);
  await touch('touchStart', [stick]);
  assert.match(await page.locator('.stick-thumb').getAttribute('style'), /translate/);
  const before = Number(await page.locator('#boost-count').innerText());
  await touch('touchStart', [stick, turbo]);
  await page.waitForFunction(initial => Number(document.getElementById('boost-count').textContent) < initial - 2, before);
  await touch('touchEnd', []);
  const drift = await point('#touch-roll', 3);
  await touch('touchStart', [stick]);
  await touch('touchStart', [stick, drift]);
  assert.equal(await page.locator('#touch-roll').getAttribute('aria-pressed'), 'true');
  await touch('touchEnd', []);
  assert.equal(await page.locator('#touch-roll').getAttribute('aria-pressed'), 'false');
  assert.ok(!(await page.locator('.stick-thumb').getAttribute('style'))?.includes('translate'));

  await page.locator('#touch-camera').tap();
  await page.getByText('BALL CAM', { exact: true }).waitFor();
  await page.locator('#touch-board').tap();
  await page.locator('#scoreboard').waitFor({ state: 'visible' });
  await page.locator('#touch-board').tap();
  await page.locator('#scoreboard').waitFor({ state: 'hidden' });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#rotate-phone').waitFor();
  const pausedClock = await page.locator('#clock').innerText();
  await page.waitForTimeout(1150);
  assert.equal(await page.locator('#clock').innerText(), pausedClock);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.locator('#rotate-phone').waitFor({ state: 'hidden' });
  await page.waitForFunction(clock => document.getElementById('clock').textContent !== clock, pausedClock);
  await page.locator('#touch-jump').tap();
  await page.locator('#pause').tap();
  await page.getByRole('dialog', { name: 'PAUSA' }).waitFor();
  await page.getByRole('button', { name: 'Torna alla lobby' }).tap();
  assert.deepEqual(errors, []);
  console.log('✓ Mobile: joystick e turbo simultanei, camera, tabellone e pausa, sospensione in verticale e ripresa in orizzontale');
} finally {
  await browser.close();
}
