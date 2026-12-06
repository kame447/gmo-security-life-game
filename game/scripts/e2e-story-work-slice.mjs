// Load the real game UI and the published scene adapter in a disposable review context.
// The dev-only fixture injects the few registration calls while the usual entry points are integrated.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const base = new URL(process.env.SLG_URL ?? 'http://127.0.0.1:5187');
const capture = process.argv.includes('--shots');
const imageRoot = new URL('../../docs/review/', import.meta.url);

const imports = `
import { WEB_PROTOTYPE } from '/src/data/web-prototype.ts';
import { WORK_REGISTRATION, WORK_PARTNER_CHAT as reviewPartnerChat } from '/src/story/experience/work-registration.ts';
import { LATER_REGISTRATION, LATER_REUNION_CHAT as reviewReunionChat,
  LATER_REUNION_CONFIRMATION as reviewReunionConfirmation } from '/src/story/experience/later-registration.ts';
import { workPartnerGreeting } from '/src/story/experience/work-partner.ts';
import { markWorkInvoiceEvidence as reviewInvoiceEvidence, workInvoiceReviewed } from '/src/story/experience/work-invoice.ts';
import * as reviewWorkScenes from '/src/story/experience/work-followups.ts';
import { laterHaruGreeting } from '/src/story/experience/later-reunion.ts';
import { experiencePhoneSignal as reviewPhoneSignal } from '/src/story/experience/scene.ts';
import * as reviewRegistry from '/src/story/experience/registry.ts';
const reviewModules = [WORK_REGISTRATION, LATER_REGISTRATION];
for (const module of reviewModules) WEB_PROTOTYPE.pages.push(...(module.webPages ?? []));
`;

const review = `
{
const reviewScenes = reviewModules.flatMap(module => module.scenes ?? []);
const reviewPlacements = reviewModules.flatMap(module => module.placements ?? []);
let reviewPosition;
let restorePlacements = () => {};
let reviewChoices = {};
let lastChoice;
const sendReviewChat = ({ threadId, id, text }) => {
  if (threadId === 'aoi') game.phone.ensureChatThread('aoi', { id: 'aoi', name: 'アオイ', icon: 'friend' });
  if (threadId === 'friend') game.phone.ensureChatThread('friend', { id: 'review-friend', name: 'ハル', icon: 'friend' });
  const contact = game.phone.chatThreads.find(thread => thread.id === threadId)?.contact;
  if (contact) game.phone.deliverChatMessage(threadId, { id, from: contact.id, text, atMs: Date.now() });
};
const syncReviewPlacements = () => {
  restorePlacements();
  const active = reviewRegistry.activeExperiencePlacements(reviewPlacements, reviewPosition, lifeState);
  restorePlacements = reviewRegistry.installExperiencePlacements(world, active);
};
const reviewInteract = signal => {
  if (!reviewPosition || signal.type !== 'interact') return;
  const entry = reviewRegistry.findExperienceScene(reviewScenes, reviewPosition, lifeState, signal);
  if (!entry) return;
  if (entry.scene.event.id === reviewWorkScenes.WORK_USB.id && !reviewWorkScenes.workUsbHeld(game.assets)) {
    return { speaker: '自分', lines: ['会議室のUSBメモリを先に拾おう。'] };
  }
  const begun = reviewRegistry.beginExperienceScene(entry, reviewPosition, lifeEvents, game.assets, signal);
  if (begun.kind === 'unavailable') return;
  if (begun.kind === 'started' && entry.scene.event.id === reviewWorkScenes.WORK_USB_PICKUP.event.id) syncReviewPlacements();
  const dialogue = begun.dialogue;
  if (entry.scene.event.id === 'story.work.partner.greeting') dialogue.lines.unshift(workPartnerGreeting(lifeState, reviewChoices));
  if (entry.scene.event.id === 'story.later.reunion.map') dialogue.lines.unshift(laterHaruGreeting(lifeState, reviewChoices));
  return dialogue;
};
game.phone.onChange(() => {
  if (reviewPosition?.stepId !== 'story.work.invoice') return;
  const signal = reviewPhoneSignal(game.phone);
  if (signal) reviewInvoiceEvidence(lifeState, signal);
});
window.__workSliceReview = {
  interact: reviewInteract,
  resolve(outcome) {
    const usb = reviewWorkScenes.finishWorkUsbHandoff(game.assets, outcome);
    if (usb && !usb.ok) throw new Error('Could not transfer the USB: ' + usb.reason);
    lastChoice = outcome.choice.id;
    if (outcome.event.id === 'story.later.reunion' && lastChoice === 'phone') sendReviewChat(reviewReunionConfirmation);
  },
  start(stageId, stepId, choices) {
    reviewPosition = { stageId, stepId };
    reviewChoices = choices;
    lastChoice = undefined;
    game.phone.setOwned(true);
    if (stepId === 'story.work.partner') game.assets.changeMoney(420000 - game.assets.moneyYen);
    syncReviewPlacements();
    for (const mail of reviewModules.flatMap(module => module.mail ?? [])) {
      if (reviewRegistry.experienceWindowOpen(mail.at, reviewPosition, lifeState)) game.phone.deliverMail({ ...mail, atMs: Date.now() });
    }
    for (const message of [reviewPartnerChat, reviewReunionChat]) {
      if (reviewRegistry.experienceWindowOpen(message.at, reviewPosition, lifeState)) sendReviewChat(message);
    }
  },
  get lastChoice() { return lastChoice; },
  get reviewed() { return workInvoiceReviewed(lifeState); },
};
}
`;

async function openReview(page, errors) {
  await page.route(/\/src\/main\.ts(?:\?|$)/, async route => {
    const response = await route.fetch();
    let source = await response.text();
    const replace = (before, after) => {
      assert.ok(before.test(source), 'The dev fixture must find the game entry hook: ' + before);
      source = source.replace(before, after);
    };
    // The normal entry can choose a route-specific catalog. The isolated fixture always uses its own scene catalog.
    replace(/\bconst lifeEvents\s*=\s*new LifeEventDirector\([\s\S]*?\);/,
      'const lifeEvents = new LifeEventDirector(reviewRegistry.experienceEventDefinitions([...CHILDHOOD_SAMPLE_EVENTS, ...STORY_EVENTS], reviewModules), lifeState);');
    replace(/\bonMapEvent:\s*\(?event\)?\s*=>/, 'onMapEvent: (event) => window.__workSliceReview?.interact(event) ??');
    replace(/\bdialogLog\.choice\(outcome\.choice\.label\);/,
      'window.__workSliceReview?.resolve(outcome); dialogLog.choice(outcome.choice.label);');
    await route.fulfill({ response, body: imports + source + review });
  });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(new URL('/?review=1&skipOpening=1', base).href);
  try {
    await page.waitForFunction(() => Boolean(window.__workSliceReview));
  } catch (error) {
    throw new Error('Could not start the slice review. ' + errors.join('\n'), { cause: error });
  }
}

async function face(page, areaId, eventKey) {
  const facing = await page.evaluate(({ areaId, eventKey }) => {
    const game = window.__slg.game;
    const area = game.world.areas.get(areaId);
    const actor = area.interactions.find(item => item.eventKey === eventKey);
    if (!actor) return false;
    for (const [dx, dy, facing] of [[0, 1, 'up'], [-1, 0, 'right'], [0, -1, 'down'], [1, 0, 'left']]) {
      for (let offset = 0; offset < (actor.w ?? 1); offset++) {
        if (game.warp({ areaId, x: actor.x + offset + dx, y: actor.y + dy, facing }) &&
            game.facingInteraction()?.id === actor.id) return true;
      }
    }
    return false;
  }, { areaId, eventKey });
  assert.ok(facing, 'Could not reach ' + eventKey);
  await page.locator('#view').focus();
}

async function readDialogue(page, mobile) {
  const lines = await page.evaluate(() => window.__slg.game.dialog?.lines ?? []);
  for (const line of lines) {
    await page.waitForFunction(expected => {
      const dialog = window.__slg.game.dialog;
      return dialog?.lines[dialog.index] === expected;
    }, line);
    if (mobile) await page.locator('#dialog').tap();
    else await page.keyboard.press('KeyZ');
  }
  return lines.join(' ');
}

async function screenshot(page, scene, name) {
  if (!capture) return;
  const folder = new URL(scene + '-20261202/', imageRoot);
  await mkdir(folder, { recursive: true });
  await page.screenshot({ path: fileURLToPath(new URL(name + '.png', folder)) });
}

const browser = await chromium.launch({ headless: true, args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const cafe = 'neighbor-shop-cafe-interior';
const office = 'office-interior';
const errors = [];
try {
  for (const [name, width, height, mobile, partnerChoice] of [
    ['desktop', 1280, 800, false, 'marry'], ['phone', 390, 844, true, 'career'],
  ]) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: mobile, isMobile: mobile });
    await context.route('**/*', route => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
    const page = await context.newPage();
    const click = selector => mobile ? page.locator(selector).tap() : page.locator(selector).click();
    const start = (stageId, stepId, choices = {}) => page.evaluate(args => window.__workSliceReview.start(...args), [stageId, stepId, choices]);
    const choose = id => click(`#life-choice [data-choice-id="${id}"]`);
    const read = () => readDialogue(page, mobile);
    const talk = async (areaId, eventKey) => {
      await face(page, areaId, eventKey);
      if (mobile) await click('#touch [data-act]');
      else await page.keyboard.press('KeyZ');
      await page.waitForFunction(() => !!window.__slg.game.dialog);
    };
    await openReview(page, errors);

    let began = Date.now();
    await start('work', 'story.work.partner', { 'story.jh.gift': mobile ? 'card' : 'book' });
    await click('#btn-phone');
    await click('[data-app="messages"]');
    await click('[data-chat-thread="aoi"]');
    await page.getByText(/隣町の喫茶店で会わない/).waitFor();
    await click('#phone-close');
    await talk(cafe, 'story.work.aoi');
    assert.match(await read(), mobile ? /カード/ : /本/);
    await talk(cafe, 'shopping.cafe.table-south-west');
    await read();
    await choose(mobile ? 'weekend' : 'weekdays');
    await read();
    await talk(cafe, 'story.work.aoi');
    await read();
    await page.locator('#life-choice').waitFor({ state: 'visible' });
    await screenshot(page, 'work-partner', name);
    await choose(partnerChoice);
    assert.equal(await page.evaluate(() => window.__workSliceReview.lastChoice), partnerChoice);
    await read();
    console.log(`PASS ${name} アオイとの相談〜決定 ${((Date.now() - began) / 1000).toFixed(1)}秒`);

    began = Date.now();
    await start('work', 'story.work.invoice');
    await talk(office, 'story.work.junior');
    assert.doesNotMatch(await read(), /torihlki|torihiki|港支店/);
    await click('#btn-phone');
    await click('[data-app="mail"]');
    assert.deepEqual(await page.locator('.phone-mail-row').evaluateAll(rows => rows.slice(0, 3).map(row => row.dataset.mail)).then(ids => ids.sort()),
      ['work-invoice-aoba', 'work-invoice-office', 'work-invoice-stationery']);
    await click('[data-mail="work-invoice-aoba"]');
    const sender = page.locator('.phone-mail-detail-address');
    if (!await sender.isVisible()) await click('.phone-mail-detail-from');
    assert.equal(await sender.textContent(), 'tanaka@torihlki.example');
    assert.match(await page.locator('.phone-mail-body').textContent(), /84,000円.*港支店/);
    await screenshot(page, 'work-invoice', name + '-mail');
    await click('#phone-home');
    await click('[data-app="web"]');
    await page.locator('.phone-web-input').fill('取引先台帳');
    await page.locator('.phone-web-input').press('Enter');
    await click('[data-web-result="https://minato-office.example/partners"]');
    await page.getByRole('button', { name: '青葉什器｜見本棚・事務机' }).click();
    await page.getByText('担当　田中　tanaka@torihiki.example', { exact: true }).waitFor();
    await page.getByText('登録口座　しおかぜ銀行　青葉支店', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.__workSliceReview.reviewed), true);
    await screenshot(page, 'work-invoice', name);
    await click('#phone-close');
    await talk(office, 'story.work.junior');
    await read();
    await choose('call');
    assert.match(await read(), /口座は変わっていなかった/);
    console.log(`PASS ${name} 請求書〜台帳〜後輩への指示 ${((Date.now() - began) / 1000).toFixed(1)}秒`);

    await start('work', 'story.work.usb');
    await talk(office, 'story.work.usb-object');
    await read();
    const usb = page.locator('.bag-grid [data-item-id="work-found-usb"]');
    const usbInBag = async quantity => {
      await click('#btn-inventory');
      await page.getByRole('heading', { name: 'もちもの' }).waitFor();
      if (quantity) {
        await usb.waitFor();
        assert.equal(await usb.getAttribute('data-quantity'), String(quantity));
      } else assert.equal(await usb.count(), 0);
      await click('.bag-close');
    };
    await usbInBag(1);
    const usbTarget = mobile ? 'story.work.usb-support' : 'story.work.usb-pc';
    await talk(office, usbTarget);
    await read();
    await page.locator('#life-choice').waitFor({ state: 'visible' });
    assert.deepEqual(await page.locator('#life-choice [data-choice-id]').evaluateAll(nodes => nodes.map(node => node.dataset.choiceId)), [mobile ? 'report' : 'plug', 'back']);
    await screenshot(page, 'work-usb-target', name);
    await choose('back');
    await read();
    await usbInBag(1);
    await talk(office, mobile ? 'story.work.usb-pc' : 'story.work.usb-support');
    await read();
    await page.locator('#life-choice').waitFor({ state: 'visible' });
    assert.deepEqual(await page.locator('#life-choice [data-choice-id]').evaluateAll(nodes => nodes.map(node => node.dataset.choiceId)), [mobile ? 'plug' : 'report', 'back']);
    await screenshot(page, 'work-usb-target', name + '-other');
    await choose('back');
    await read();
    await usbInBag(1);
    await talk(office, usbTarget);
    await read();
    await choose(mobile ? 'report' : 'plug');
    await read();
    await usbInBag(0);
    console.log(`PASS ${name} USBの拾得、保留、決定と在庫`);

    began = Date.now();
    await start('later', 'story.later.reunion', { 'story.jh.club': mobile ? 'culture' : 'sports' });
    await talk(cafe, 'optional.cafe.friend');
    assert.match(await read(), mobile ? /文化部/ : /部活帰り/);
    await choose(mobile ? 'bench' : 'river');
    await read();
    await talk(cafe, 'optional.cafe.friend');
    await read();
    await page.locator('#life-choice').waitFor({ state: 'visible' });
    await screenshot(page, 'later-reunion', name);
    await choose(mobile ? 'phone' : 'talk');
    await read();
    if (mobile) {
      await click('#btn-phone');
      await click('[data-app="messages"]');
      await click('[data-chat-thread="friend"]');
      await page.locator('[data-chat-message="later-reunion-confirmation"]').getByText(/土曜のお昼/).waitFor();
      await click('#phone-close');
    }
    console.log(`PASS ${name} ハルとの再会〜地図〜約束 ${((Date.now() - began) / 1000).toFixed(1)}秒`);
    await context.close();
  }
  assert.deepEqual(errors, []);
  console.log('8 checks passed');
} finally {
  await browser.close();
}
