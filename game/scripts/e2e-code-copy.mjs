// A verification code in a mail can be selected with the pointer, copied with Ctrl/Cmd+C and pasted
// into a text box inside the phone with Ctrl/Cmd+V (#437). Phone screens keep their own text boxes.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';

const url = process.env.SLG_URL ?? 'http://127.0.0.1:5173';
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch({ headless: true });
const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
const errors = [];

async function open(options) {
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(String(error)));
  const target = new URL(url); target.searchParams.set('review', '1');
  await page.goto(gameplayUrl(target.href));
  await page.waitForFunction(() => !!window.__slg?.game && !!document.querySelector('#hud')?.textContent.trim());
  await page.evaluate(() => window.__slg.game.phone.deliverMail({ id: 'code-copy', from: 'PicDays', fromAddress: 'security@picdays.example',
    subject: 'ログイン認証コード', body: '認証コード：482913\n有効期限は5分です。', atMs: Date.now(), authentication: 'pass' }));
  return { context, page };
}

try {
  // Desktop: real drag selection, real copy and paste keys.
  const desktop = await open({ viewport: { width: 1280, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = desktop.page;
  await page.locator('#btn-phone').click(); await page.locator('[data-app="mail"]').click(); await page.locator('[data-mail="code-copy"]').click();
  const line = page.locator('.phone-mail-body p').first();
  const box = await line.evaluate(element => {
    const text = element.firstChild, start = text.textContent.indexOf('482913');
    const range = document.createRange(); range.setStart(text, start); range.setEnd(text, start + 6);
    const rect = range.getBoundingClientRect(); return { left: rect.left, right: rect.right, y: rect.top + rect.height / 2 };
  });
  await page.mouse.move(box.left + 1, box.y); await page.mouse.down(); await page.mouse.move(box.right + 4, box.y, { steps: 6 }); await page.mouse.up();
  assert.equal(await page.evaluate(() => String(getSelection())), '482913', 'the code can be selected by dragging');
  if (shots) await page.locator('#phone-device').screenshot({ path: `${shots}/desktop-selected.png` });
  await page.keyboard.press(`${mod}+c`);
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), '482913', 'Ctrl/Cmd+C copies it');
  // A code box shaped like the verification form's (class and place); the phone must not swallow Ctrl/Cmd+V.
  await page.evaluate(() => { const input = document.createElement('input'); input.className = 'game-password'; input.id = 'code-probe'; input.maxLength = 6;
    document.querySelector('.smartphone-body').append(input); });
  await page.locator('#code-probe').focus(); await page.keyboard.press(`${mod}+v`);
  assert.equal(await page.locator('#code-probe').inputValue(), '482913', 'Ctrl/Cmd+V pastes it');
  console.log('PASS desktop: drag-select, copy and paste the verification code');
  await desktop.context.close();

  // Phone: touch long-press selection depends on the same CSS, so check it is selectable and the box takes text.
  const phone = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const mobile = phone.page;
  await mobile.locator('#btn-phone').tap(); await mobile.locator('[data-app="mail"]').tap(); await mobile.locator('[data-mail="code-copy"]').tap();
  assert.equal(await mobile.locator('.phone-mail-body p').first().evaluate(element => getComputedStyle(element).userSelect), 'text');
  if (shots) await mobile.locator('#phone-device').screenshot({ path: `${shots}/mobile-mail-code.png` });
  console.log('PASS phone: the code text is selectable');
  await phone.context.close();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
