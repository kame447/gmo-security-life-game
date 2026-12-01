import { describe, expect, it } from 'vitest';
import { WORK_INVOICE_DIRECTORY, WORK_INVOICE_MAIL_ID, WORK_INVOICE_MAILS, WORK_INVOICE_VENDOR, WORK_INVOICE_WEB_PAGES } from '../src/data/work-invoice';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { WebModel } from '../src/phone/web/model';
import { PlayerAssets } from '../src/state/assets';
import { STORY_EVENTS } from '../src/story/events';
import { beginExperienceScene, experienceEventDefinitions, findExperienceScene } from '../src/story/experience/registry';
import { WORK_USB, WORK_USB_OBJECT, WORK_USB_PC, WORK_USB_SUPPORT } from '../src/story/experience/work-followups';
import { WORK_INVOICE, WORK_INVOICE_ACTOR, WORK_INVOICE_BRIEFING, markWorkInvoiceEvidence, workInvoiceReviewed } from '../src/story/experience/work-invoice';
import { WORK_PARTNER, WORK_PARTNER_ACTOR, WORK_PARTNER_GREETING, WORK_PARTNER_PLANS, workPartnerGreeting } from '../src/story/experience/work-partner';
import { WORK_REGISTRATION } from '../src/story/experience/work-registration';
import { evaluateLife, type StoryEventDef } from '../src/story/score';
import { parseStorySave } from '../src/story/state';
import { buildWorld, isSolidTile } from '../src/world';

const definitions = experienceEventDefinitions(STORY_EVENTS, [WORK_REGISTRATION]);
const assets = new PlayerAssets();
const interaction = (areaId: string, eventKey: string) => ({ type: 'interact', areaId, eventKey, interactionId: eventKey } as const);

function workInteraction(life: LifeEventDirector, stepId: string, areaId: string, eventKey: string) {
  const position = { stageId: 'work', stepId };
  const signal = interaction(areaId, eventKey);
  const scene = findExperienceScene(WORK_REGISTRATION.scenes, position, life.state, signal);
  if (!scene) return null;
  return { id: scene.scene.event.id, result: beginExperienceScene(scene, position, life, assets, signal) };
}

describe('the café promise', () => {
  it.each(['book', 'card', undefined])('recalls the gift in new and older saves (%s)', gift => {
    const life = new LifeState();
    const name = gift === 'book' ? '本' : gift === 'card' ? 'カード' : '放課後';
    const choices: Record<string, string> = gift ? { 'story.jh.gift': gift } : {};
    expect(workPartnerGreeting(life, choices)).toContain(name);
    if (gift) life.record('story.jh.gift', gift);
    expect(workPartnerGreeting(life, {})).toContain(name);
  });

  it.each(['marry', 'career'])('keeps both paths open and records the same person and skill (%s)', choice => {
    const areaId = 'neighbor-shop-cafe-interior';
    const stepId = WORK_PARTNER.event.id;
    const life = new LifeEventDirector(definitions);
    expect(workInteraction(life, stepId, areaId, 'shopping.cafe.table-south-west')).toBeNull();
    expect(workInteraction(life, stepId, areaId, WORK_PARTNER_ACTOR.eventKey)?.id).toBe(WORK_PARTNER_GREETING.event.id);
    expect(life.pending).toBeNull();
    expect(workInteraction(life, stepId, areaId, 'shopping.cafe.table-south-west')?.id).toBe(WORK_PARTNER_PLANS.event.id);
    expect(life.choose('weekdays')?.lines.join('')).toContain('木曜');
    expect(workInteraction(life, stepId, areaId, WORK_PARTNER_ACTOR.eventKey)?.id).toBe(stepId);
    const outcome = life.choose(choice);
    expect(outcome?.choice.id).toBe(choice);
    expect(life.state.relationship('school.junior-high.classmate').memories).toEqual([
      { id: 'work.cafe-promise', label: '喫茶店でこれからのことを話した' },
    ]);
    expect(life.state.ability('communication')).toBeGreaterThan(0);
    expect(WORK_PARTNER.event.choices[0].effects).toEqual(WORK_PARTNER.event.choices[1].effects);
  });
});

describe('invoice review', () => {
  it('requires opening the actual invoice and supplier record to complete the comparison', () => {
    const life = new LifeState();
    const web = new WebModel({ pages: WORK_INVOICE_WEB_PAGES });
    const invoice = WORK_INVOICE_MAILS.find(mail => mail.id === WORK_INVOICE_MAIL_ID)!;
    const registered = WORK_INVOICE_WEB_PAGES.find(page => page.address === WORK_INVOICE_VENDOR)!;
    expect([...WORK_INVOICE_BRIEFING.event.intro, ...WORK_INVOICE.event.intro].join(' ')).not.toMatch(/torihlki|torihiki|港支店|青葉支店/);
    expect(WORK_INVOICE_MAILS).toHaveLength(3);
    expect(invoice.body).toMatch(/AO-042.*84,000円/);
    expect(registered.paragraphs.join(' ')).toMatch(/AO-042.*84,000円/);
    expect(invoice.fromAddress).not.toBe(registered.paragraphs[0].split('　').at(-1));
    expect(web.search('取引先台帳')).toBe(true);
    expect(web.view).toMatchObject({ kind: 'results', results: [{ address: WORK_INVOICE_DIRECTORY }] });
    expect(markWorkInvoiceEvidence(life, { type: 'web', target: WORK_INVOICE_DIRECTORY })).toBe(false);
    expect(markWorkInvoiceEvidence(life, { type: 'mail', target: 'work-invoice-stationery' })).toBe(false);
    expect(markWorkInvoiceEvidence(life, { type: 'mail', target: invoice.id })).toBe(true);
    expect(workInvoiceReviewed(life)).toBe(false);
    expect(web.open(WORK_INVOICE_VENDOR)).toBe(true);
    expect(web.view).toMatchObject({ kind: 'page', page: registered });
    expect(markWorkInvoiceEvidence(life, { type: 'web', target: WORK_INVOICE_VENDOR })).toBe(true);
    expect(markWorkInvoiceEvidence(life, { type: 'web', target: WORK_INVOICE_VENDOR })).toBe(false);
    expect(workInvoiceReviewed(LifeState.from(life.toJSON()))).toBe(true);
  });

  it('lets a new colleague defer or use the independent confirmation path immediately', () => {
    const stepId = WORK_INVOICE.event.id;
    const life = new LifeEventDirector(definitions);
    const approach = () => workInteraction(life, stepId, 'office-interior', WORK_INVOICE_ACTOR.eventKey);
    expect(approach()?.id).toBe(WORK_INVOICE_BRIEFING.event.id);
    expect(approach()?.id).toBe(stepId);
    expect(life.choose('review')?.deferred).toBe(true);
    expect(life.state.experienced(stepId)).toBe(false);
    expect(approach()?.id).toBe(stepId);
    expect(life.choose('call')?.choice).toMatchObject({ score: { judgment: 'safe', ties: 1 } });
    expect(life.state.relationship('work.office.junior').level).toBe('unmet');
    expect(approach()).toBeNull();
  });
});

it('keeps pre-slice money deltas and re-evaluates existing choices without changing their memories', () => {
  const replacements: readonly StoryEventDef[] = WORK_REGISTRATION.events;
  for (const replacement of replacements) {
    const previous = STORY_EVENTS.find(event => event.id === replacement.id);
    for (const choice of previous?.choices ?? []) {
      const next = replacement.choices?.find(candidate => candidate.id === choice.id);
      expect(next?.score, replacement.id + '/' + choice.id).toEqual(choice.score);
      expect(evaluateLife({ [replacement.id]: choice.id }, 420_000, definitions))
        .toEqual(evaluateLife({ [replacement.id]: choice.id }, 420_000, STORY_EVENTS));
    }
  }
  const old = evaluateLife({ 'story.work.partner': 'marry', 'story.work.invoice': 'call' }, 420_000, definitions);
  expect(old.dailyMemories).toEqual(['大切な人と家族になった。']);
  expect(old.securityMemories).toEqual(['振込先の変更メールは、アドレスの違いに気づき電話で確かめて防いだ。']);
});

it('uses clear tiles in the existing café and office', () => {
  const world = buildWorld();
  for (const { areaId, interaction: actor } of WORK_REGISTRATION.placements) {
    expect(isSolidTile(world.areas.get(areaId)!, actor.x, actor.y), actor.id).toBe(false);
  }
});

it.each([
  [WORK_USB_PC.eventKey, 'plug'], [WORK_USB_SUPPORT.eventKey, 'report'],
])('can take the found USB to %s after picking it up', (target, choice) => {
  const life = new LifeEventDirector(definitions);
  const use = (key: string) => workInteraction(life, WORK_USB.id, 'office-interior', key);
  expect(use(target)).toBeNull();
  expect(use(WORK_USB_OBJECT.eventKey)?.result.kind).toBe('started');
  expect(use(target)?.id).toBe(WORK_USB.id);
  expect(life.choose(choice)?.choice.id).toBe(choice);
});

it('keeps the preceding required choices on old and in-progress saves', () => {
  const raw = {
    v: 2, phase: 'stage', stageIndex: 3,
    stepsDone: ['story.work.first-day', 'story.work.account-sale', 'story.work.welcome', 'story.work.mistake', 'story.work.usb'],
    choices: { 'story.work.usb': 'report' },
  };
  const old = parseStorySave({ ...raw,
    stepsDone: [...raw.stepsDone, WORK_PARTNER.event.id],
    choices: { ...raw.choices, [WORK_PARTNER.event.id]: 'career' },
  });
  expect(old?.stepsDone.at(-1)).toBe(WORK_PARTNER.event.id);
  expect(old?.choices[WORK_PARTNER.event.id]).toBe('career');
  const life = new LifeEventDirector(definitions);
  life.begin(WORK_PARTNER_GREETING.event.id, { areaId: 'neighbor-shop-cafe-interior' });
  life.begin(WORK_PARTNER_PLANS.event.id, { areaId: 'neighbor-shop-cafe-interior' });
  life.choose('weekend');
  const restored = new LifeEventDirector(definitions, LifeState.from(life.state.toJSON()));
  expect(parseStorySave(raw)?.stepsDone).not.toContain(WORK_PARTNER.event.id);
  expect(workInteraction(restored, WORK_PARTNER.event.id, 'neighbor-shop-cafe-interior', WORK_PARTNER_ACTOR.eventKey)?.id)
    .toBe(WORK_PARTNER.event.id);
});
