import { describe, expect, it } from 'vitest';
import { getItemDefinition } from '../src/data/items';
import { WORK_INVOICE_DIRECTORY, WORK_INVOICE_MAIL_ID, WORK_INVOICE_MAILS, WORK_INVOICE_VENDOR, WORK_INVOICE_WEB_PAGES } from '../src/data/work-invoice';
import { WORK_FOUND_USB } from '../src/data/work-usb';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { lifeChangeText } from '../src/life/progress';
import { WebModel } from '../src/phone/web/model';
import { PlayerAssets } from '../src/state/assets';
import { STORY_EVENTS } from '../src/story/events';
import { beginExperienceScene, experienceEventDefinitions, findExperienceScene } from '../src/story/experience/registry';
import { activeWorkExperienceEvent, finishWorkUsbHandoff, WORK_BANK_FRAUD, WORK_FIRST_DAY, WORK_USB, WORK_USB_OBJECT, WORK_USB_PC, WORK_USB_SUPPORT,
  workUsbHeld, WORK_WELCOME, WORK_WELCOME_ACTOR } from '../src/story/experience/work-followups';
import { WORK_INVOICE, WORK_INVOICE_ACTOR, WORK_INVOICE_BRIEFING, markWorkInvoiceEvidence, workInvoiceReviewed } from '../src/story/experience/work-invoice';
import { WORK_PARTNER, WORK_PARTNER_ACTOR, WORK_PARTNER_GREETING, WORK_PARTNER_PLANS, workPartnerGreeting } from '../src/story/experience/work-partner';
import { WORK_REGISTRATION } from '../src/story/experience/work-registration';
import { bindWorkHistory, workEvaluationEvents } from '../src/story/experience/work-history';
import { evaluateLife, type StoryEventDef } from '../src/story/score';
import { parseStorySave } from '../src/story/state';
import { buildWorld, isSolidTile } from '../src/world';

const definitions = workEvaluationEvents(experienceEventDefinitions(STORY_EVENTS, [WORK_REGISTRATION]));
const interaction = (areaId: string, eventKey: string) => ({ type: 'interact', areaId, eventKey, interactionId: eventKey } as const);

function workInteraction(life: LifeEventDirector, stepId: string, areaId: string, eventKey: string, assets = new PlayerAssets()) {
  const position = { stageId: 'work', stepId };
  const signal = interaction(areaId, eventKey);
  const scene = findExperienceScene(WORK_REGISTRATION.scenes, position, life.state, signal);
  if (!scene) return null;
  if (scene.scene.event.id === WORK_USB.id && !workUsbHeld(assets)) return null;
  return { id: scene.scene.event.id, result: beginExperienceScene(scene, position, life, assets, signal) };
}

describe('the café promise', () => {
  it.each(['book', 'card', undefined])('recalls the gift in new and older saves (%s)', gift => {
    const life = new LifeState();
    const name = gift === 'book' ? '本' : gift === 'card' ? 'カード' : '時間';
    const choices: Record<string, string> = gift ? { 'story.jh.gift': gift } : {};
    expect(workPartnerGreeting(life, choices)).toContain(name);
    if (gift) life.record('story.jh.gift', gift);
    expect(workPartnerGreeting(life, {})).toContain(name);
  });

  it.each([['marry', 0], ['marry', 2], ['career', 0], ['career', 2]] as const)(
    'records the shared memory without announcing a new acquaintance (%s, %i prior points)', (choice, points) => {
    const areaId = 'neighbor-shop-cafe-interior';
    const stepId = WORK_PARTNER.event.id;
    const life = new LifeEventDirector(definitions);
    if (points) life.state.apply([{ kind: 'relationship', personId: 'school.junior-high.classmate', gain: 'medium',
      reason: '以前からの交流' }]);
    expect(workInteraction(life, stepId, areaId, 'shopping.cafe.table-south-west')).toBeNull();
    expect(workInteraction(life, stepId, areaId, WORK_PARTNER_ACTOR.eventKey)?.id).toBe(WORK_PARTNER_GREETING.event.id);
    expect(life.pending).toBeNull();
    expect(workInteraction(life, stepId, areaId, 'shopping.cafe.table-south-west')?.id).toBe(WORK_PARTNER_PLANS.event.id);
    expect(life.choose('weekdays')?.lines.join('')).toContain('木曜');
    expect(workInteraction(life, stepId, areaId, WORK_PARTNER_ACTOR.eventKey)?.id).toBe(stepId);
    const outcome = life.choose(choice);
    expect(outcome?.choice.id).toBe(choice);
    expect(life.state.relationship('school.junior-high.classmate').memories).toEqual([
      { id: 'work.cafe-promise', label: 'カフェでこれからのことを話した' },
    ]);
    expect(life.state.relationship('school.junior-high.classmate').points).toBe(points);
    const display = outcome!.changes!.map(lifeChangeText).join('\n');
    expect(display).toContain('アオイとの思い出「カフェでこれからのことを話した」');
    expect(display).not.toMatch(/関係が「|顔見知り|気軽に話せる/);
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
    const area = world.areas.get(areaId)!;
    if (!actor) continue;
    if (actor && (actor as { sprite?: string }).sprite?.endsWith('-seated')) {
      // A seated person sits on a chair tile; someone must be able to stand next to them to talk.
      const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => !isSolidTile(area, actor.x + dx, actor.y + dy));
      expect(sides.length, actor.id).toBeGreaterThan(0);
      continue;
    }
    expect(isSolidTile(area, actor.x, actor.y), actor.id).toBe(false);
  }
});

it.each([
  [WORK_USB_PC.eventKey, 'plug-report'], [WORK_USB_SUPPORT.eventKey, 'report'],
])('picks up, preserves and uses the real USB once at %s', (target, choice) => {
  let state = new LifeState();
  let life = new LifeEventDirector(bindWorkHistory(definitions, state), state);
  let assets = new PlayerAssets();
  const use = (key: string) => workInteraction(life, WORK_USB.id, 'office-interior', key, assets);
  expect(getItemDefinition(WORK_FOUND_USB.id)).toEqual(WORK_FOUND_USB);
  expect(assets.quantity(WORK_FOUND_USB.id)).toBe(0);
  expect(use(target)).toBeNull();
  expect(use(WORK_USB_OBJECT.eventKey)?.result.kind).toBe('started');
  expect(assets.quantity(WORK_FOUND_USB.id)).toBe(1);
  expect(use(WORK_USB_OBJECT.eventKey)).toBeNull();

  const savedPickup = JSON.stringify({ assets: assets.snapshot(), life: life.state.toJSON() });
  const saved = JSON.parse(savedPickup);
  state = LifeState.from(saved.life);
  life = new LifeEventDirector(bindWorkHistory(definitions, state), state);
  assets = new PlayerAssets(saved.assets);
  expect(assets.quantity(WORK_FOUND_USB.id)).toBe(1);
  expect(use(WORK_USB_OBJECT.eventKey)).toBeNull();
  expect(use(target)?.id).toBe(WORK_USB.id);
  const opposite = choice === 'plug-report' ? 'report' : 'plug-report';
  expect(life.pending?.event.choices?.map(item => item.id)).toEqual([choice, 'back']);
  expect(life.choose(opposite)).toBeNull();
  expect(assets.quantity(WORK_FOUND_USB.id)).toBe(1);
  expect(life.state.experienced(WORK_USB.id)).toBe(false);
  const back = life.choose('back')!;
  expect(back.deferred).toBe(true);
  expect(finishWorkUsbHandoff(assets, back)).toBeUndefined();
  expect(assets.quantity(WORK_FOUND_USB.id)).toBe(1);
  expect(life.state.experienced(WORK_USB.id)).toBe(false);
  const otherTarget = target === WORK_USB_PC.eventKey ? WORK_USB_SUPPORT.eventKey : WORK_USB_PC.eventKey;
  expect(use(otherTarget)?.id).toBe(WORK_USB.id);
  expect(life.pending?.event.choices?.map(item => item.id)).toEqual([opposite, 'back']);
  life.cancel();
  expect(assets.quantity(WORK_FOUND_USB.id)).toBe(1);

  expect(use(target)?.id).toBe(WORK_USB.id);
  const decided = life.choose(choice)!;
  expect(decided.choice.id).toBe(choice);
  expect(finishWorkUsbHandoff(assets, decided)).toEqual({ ok: true });
  expect(assets.quantity(WORK_FOUND_USB.id)).toBe(0);
  expect(use(target)).toBeNull();
  const restoredAssets = new PlayerAssets(JSON.parse(JSON.stringify(assets.snapshot())));
  expect(restoredAssets.quantity(WORK_FOUND_USB.id)).toBe(0);
  expect(life.state.chose(WORK_USB.id, choice)).toBe(true);
});

it.each(['university', 'vocational', 'employment'] as const)('selects and re-evaluates both bank responses for %s', route => {
  const active = activeWorkExperienceEvent(WORK_BANK_FRAUD.id, route)!;
  const onUniversityRoute = route === 'university';
  const suffix = onUniversityRoute ? '' : '-post-school';
  expect(active.id).toBe(WORK_BANK_FRAUD.id);
  expect(active.choices?.map(choice => choice.id)).toEqual(['leave' + suffix, 'report' + suffix]);
  for (const legacyChoiceId of ['leave', 'report']) {
    const life = new LifeEventDirector([active]);
    expect(life.begin(active.id, { areaId: 'office-interior' })).not.toBeNull();
    const id = life.choose(legacyChoiceId + suffix)?.choice.id;
    expect(id).toBe(legacyChoiceId + suffix);
    const resumed = parseStorySave({
      v: 2, phase: 'stage', stageIndex: 3, stepsDone: [active.id], choices: { [active.id]: id },
    })!;
    expect(resumed.choices[active.id]).toBe(id);
    const evaluation = evaluateLife(resumed.choices, 420_000, definitions);
    const legacy = evaluateLife({ [active.id]: legacyChoiceId }, 420_000, STORY_EVENTS);
    expect(evaluation.damages).toBe(legacy.damages);
    expect(evaluation.responses).toBe(legacy.responses);
    expect(active.choices?.find(choice => choice.id === id)?.score)
      .toEqual(WORK_BANK_FRAUD.choices.find(choice => choice.id === legacyChoiceId)?.score);
    expect(evaluation.securityMemories.join(' ')).toMatch(onUniversityRoute ? /大学で無料Wi-Fi/ : /以前、カフェの無料Wi-Fi/);
    if (onUniversityRoute) expect(evaluation).toEqual(legacy);
  }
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


it('starts the new assignment only when approaching the office mentor, retaining the original choices and notice ID', () => {
  const life = new LifeEventDirector(definitions);
  const id = WORK_FIRST_DAY.id;
  expect(workInteraction(life, id, 'town-neighbor', 'office.mentor')).toBeNull();
  expect(workInteraction(life, id, 'office-interior', 'office.colleague')).toBeNull();
  expect(life.pending).toBeNull();
  expect(WORK_REGISTRATION.mail.find(mail => mail.id === 'story.story.work.first-day')?.at.stepIds).toEqual([id]);
  expect(workInteraction(life, id, 'office-interior', 'office.mentor')?.id).toBe(id);
  expect(life.pending?.event.choices?.map(choice => choice.id)).toEqual(['ask', 'self']);
  expect(life.choose('ask')?.choice.id).toBe('ask');
  expect(workInteraction(life, id, 'office-interior', 'office.mentor')).toBeNull();
});


it('preserves payroll branch IDs, scores and memories when displaying the new comparison', () => {
  const id = 'story.work.account-sale';
  const previous = STORY_EVENTS.find(event => event.id === id)!;
  const current = definitions.find(event => event.id === id)!;
  expect(current.choices?.map(({ id, score, memory }) => ({ id, score, memory })))
    .toEqual(previous.choices?.map(({ id, score, memory }) => ({ id, score, memory })));
  expect(current.intro.join('')).not.toContain('社内ポータルには同じ案内が見当たらない');
  for (const choice of ['send', 'check']) {
    const life = new LifeEventDirector(definitions);
    expect(life.begin(id, { areaId: 'office-interior' })).toBeTruthy();
    expect(life.choose(choice)?.choice.id).toBe(choice);
  }
});


describe('welcome party', () => {
  it.each(['speech', 'short'])('requires talking to the colleague and preserves the old choice (%s)', choice => {
    const id = WORK_WELCOME.event.id;
    const life = new LifeEventDirector(definitions);
    // The party is held in the izakaya south-west of the neighbor station: the colleague there starts it, not at the office or a cafe.
    expect(workInteraction(life, id, 'neighbor-shop-cafe-interior', WORK_WELCOME_ACTOR.eventKey)).toBeNull();
    expect(workInteraction(life, id, 'office-interior', WORK_WELCOME_ACTOR.eventKey)).toBeNull();
    expect(workInteraction(life, id, 'neighbor-izakaya-interior', WORK_WELCOME_ACTOR.eventKey)?.id).toBe(id);
    expect(life.choose(choice)?.choice).toMatchObject({ id: choice, score: { ties: choice === 'speech' ? 2 : 1 } });
    expect(workInteraction(life, id, 'neighbor-izakaya-interior', WORK_WELCOME_ACTOR.eventKey)).toBeNull();
    expect(WORK_REGISTRATION.placements.some(p => p.interaction === WORK_WELCOME_ACTOR && p.at.stepIds?.includes(id))).toBe(true);
    expect(WORK_REGISTRATION.mail.some(m => m.id === 'work-welcome-invitation' && m.at.stepIds?.includes(id))).toBe(true);
  });
});
