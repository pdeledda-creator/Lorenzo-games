import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const chrome = process.env.CHROME_PATH ?? ['/usr/bin/chromium', '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
if (!chrome) throw new Error('Imposta CHROME_PATH sul percorso di Chrome o Chromium.');
const args = process.env.RCA_SOFTWARE_GL ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [];
const browser = await chromium.launch({ executablePath: chrome, args });
const captures = process.env.RCA_SCREENSHOTS;
if (captures) mkdirSync(captures, { recursive: true });

try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 760 } });
  page.setDefaultTimeout(45_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.addInitScript(() => {
    if (!localStorage.getItem('rca-profile')) {
      localStorage.setItem('rca-profile', JSON.stringify({ name: 'Pilota 09', xp: 2250,
        title: 'Pilota rookie', color: '#2c8fff', avatar: '🤖', banner: '#253c69', wins: 3 }));
    }
  });
  await page.goto(process.env.RCA_TEST_URL ?? 'http://127.0.0.1:3000/');
  await page.locator('#loading').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#badge-name').innerText(), 'Pilota 09');
  assert.equal(await page.locator('#level').innerText(), 'LIVELLO 5');
  assert.ok(await page.locator('canvas').evaluate(canvas => canvas.getContext('webgl2') !== null));
  if (captures) await page.screenshot({ path: join(captures, 'lobby.png'), timeout: 65_000 });
  console.log('✓ Lobby WebGL e profilo Alpha 0.9');

  await page.getByRole('button', { name: 'Garage' }).click();
  await page.getByLabel('Auto', { exact: true }).selectOption('vortex');
  assert.equal(await page.locator('#showcase-car').innerText(), 'VORTEX');
  assert.equal(await page.locator('#showcase-status').innerText(), 'ANTEPRIMA AUTO');
  if (captures) await page.screenshot({ path: join(captures, 'vortex.png'), timeout: 65_000 });
  await page.getByRole('button', { name: 'Equipaggia', exact: true }).click();
  assert.equal(await page.locator('#garage-car-status').innerText(), 'Equipaggiata');
  await page.getByRole('button', { name: 'Chiudi' }).click();
  await page.getByRole('button', { name: 'Profilo', exact: true }).click();
  await page.getByLabel('Nickname').fill('Pilota test');
  await page.getByRole('button', { name: 'Salva profilo' }).click();
  assert.equal(await page.locator('#badge-name').innerText(), 'Pilota test');

  await page.getByRole('button', { name: 'Impostazioni' }).click();
  await page.getByRole('button', { name: /Turbo \(on\/off\)/ }).click();
  await page.keyboard.press('KeyB');
  assert.match(await page.locator('#key-status').innerText(), /· B$/);
  await page.getByRole('button', { name: 'Chiudi' }).click();
  await page.getByRole('button', { name: 'Ricompense' }).click();
  assert.equal(await page.getByRole('button', { name: 'Nessuna esplosione · selezionata' }).getAttribute('aria-pressed'), 'true');
  assert.equal(await page.getByRole('button', { name: 'Equipaggia Buco nero' }).count(), 0);
  await page.getByRole('button', { name: 'Anteprima di Buco nero' }).click();
  await page.getByRole('heading', { name: 'Buco nero' }).waitFor();
  await page.getByRole('button', { name: 'Riproduci' }).click();
  await page.getByRole('button', { name: 'Torna alle ricompense' }).click();
  await page.getByRole('button', { name: 'Equipaggia Onda abissale' }).click();
  await page.locator('.goal-reward').filter({ hasText: 'Onda abissale' }).getByText('Equipaggiata').waitFor();
  await page.getByRole('button', { name: 'Chiudi' }).click();
  await page.reload();
  await page.locator('#loading').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#badge-name').innerText(), 'Pilota test');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('rca-keys')).boost), 'KeyB');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('rca-profile')).goalEffect), 'abyss');
  await page.getByRole('button', { name: 'Ricompense' }).click();
  await page.getByRole('button', { name: 'Nessuna esplosione', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Nessuna esplosione · selezionata' }).getAttribute('aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('rca-profile')).goalEffect), undefined);
  await page.getByRole('button', { name: 'Chiudi' }).click();
  console.log('✓ Anteprima, equipaggiamento e disattivazione delle esplosioni');
  assert.equal(await page.locator('#showcase-car').innerText(), 'VORTEX');
  console.log('✓ Vortex in 3D, equipaggiamento e salvataggio');
  console.log('✓ Modifiche al profilo e rimappatura persistenti');

  await page.locator('#play').click();
  assert.deepEqual(await page.locator('#difficulty option').allTextContents(), ['STARTER', 'ROOKIE', 'PRO', 'ELITE', 'GOD']);
  await page.locator('#difficulty').selectOption({ label: 'PRO' });
  await page.getByText('1v1 contro il computer · 3 minuti').waitFor();
  const initialClock = await page.locator('#start-match').evaluate(button => {
    button.click();
    return document.getElementById('clock').textContent;
  });
  assert.equal(initialClock, '3:00');
  await page.locator('#match-ui').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#arena-name').innerText(), 'Dark Galaxy');
  await page.waitForFunction(() => document.getElementById('clock').textContent !== '3:00');
  if (captures) await page.screenshot({ path: join(captures, 'partita.png'), timeout: 65_000 });

  await page.keyboard.press('KeyL');
  await page.getByText('BALL CAM', { exact: true }).waitFor();
  await page.keyboard.press('KeyL');
  await page.getByText('CAR CAM', { exact: true }).waitFor();
  await page.keyboard.press('Tab');
  await page.locator('#scoreboard').waitFor({ state: 'visible' });
  assert.match(await page.locator('#team-0').innerText(), /Pilota test · Vortex/);
  await page.keyboard.press('Tab');
  await page.locator('#scoreboard').waitFor({ state: 'hidden' });

  const fuel = Number(await page.locator('#boost-count').innerText());
  await page.keyboard.down('ArrowUp');
  await page.keyboard.press('KeyB');
  await page.waitForFunction(initial => Number(document.getElementById('boost-count').textContent) < initial - 3, fuel);
  await page.keyboard.press('KeyB');
  await page.keyboard.up('ArrowUp');
  assert.match(await page.locator('#control-guide').innerText(), /Flip.*secondo salto/);
  await page.keyboard.press('AltRight');
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.keyboard.down('ArrowRight');
  await page.keyboard.press('AltRight');
  await page.keyboard.up('ArrowRight');
  await page.keyboard.press('Space');
  await page.getByRole('dialog', { name: 'PAUSA' }).waitFor();
  const frozen = await page.locator('#clock').innerText();
  await new Promise(resolve => setTimeout(resolve, 1150));
  assert.equal(await page.locator('#clock').innerText(), frozen);
  await page.getByRole('button', { name: 'Riprendi' }).click();
  await page.waitForFunction(clock => document.getElementById('clock').textContent !== clock, frozen);
  await page.getByRole('button', { name: 'Pausa', exact: true }).click();
  await page.getByRole('button', { name: 'Torna alla lobby' }).click();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('rca-profile')).xp), 2250);
  assert.deepEqual(errors, []);
  console.log('✓ 1v1, camera, tabellone, turbo, pausa e abbandono senza XP');
} finally {
  await browser.close();
}
