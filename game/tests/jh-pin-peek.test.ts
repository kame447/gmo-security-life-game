import { describe, expect, it } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { CHILDHOOD_SAMPLE_EVENTS } from '../src/events/samples/childhood';
import { feetAtTile } from '../src/core/coords';
import { canStand } from '../src/map/explorer';
import { Game } from '../src/session/game';
import { StoryDirector } from '../src/story/director';
import { STORY_PLACES } from '../src/story/config';
import { storyExperienceEvents } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { JH_ACCOUNT_ID } from '../src/story/experience/jh-account';
import { JH_MEMO_RANKING_ID } from '../src/story/experience/jh-memo-ranking';
import { JH_PIN_PEEK_ID, JH_PIN_PEEK_REGISTRATION } from '../src/story/experience/jh-pin-peek';
import { parseStorySave } from '../src/story/state';
import { SOFTWARE_UPDATE_EVENT_ID } from '../src/phone/software-update';
import { PUZZLE_PERMISSIONS_EVENT_ID } from '../src/phone/puzzle-permissions';
import { encodeScreenPin, isGuessablePin, screenPinStrength, type ScreenPinId } from '../src/phone/screen-pin';
import { buildWorld } from '../src/world';

const pinId = (digits: string) => encodeScreenPin(digits) as ScreenPinId;
const BEFORE = ['story.jh.entrance', 'story.jh.club', JH_ACCOUNT_ID, JH_MEMO_RANKING_ID, PUZZLE_PERMISSIONS_EVENT_ID, SOFTWARE_UPDATE_EVENT_ID];

function setup(saved?: ReturnType<StoryDirector['save']>, gameSave?: unknown) {
  const progress = new LifeState({ rollSeed: 123 });
  const life = new LifeEventDirector([...CHILDHOOD_SAMPLE_EVENTS, ...storyExperienceEvents(progress)], progress);
  const story = saved ? StoryDirector.resume(saved, life) : StoryDirector.newGame(life, true);
  const presented: { kind: string; spoken: number; report?: { verdict: string; damage: boolean } }[] = [];
  const mails: string[] = [];
  const game = new Game(buildWorld(), { save: gameSave, initialPhoneOwned: true, start: story.startPoint,
    portalGuard: p => story.canUsePortal(p), canRide: () => story.canRide,
    sink: { onMapEvent: e => story.onMapEvent(e) ?? life.onMapEvent(e) } });
  const host: Parameters<StoryDirector['attach']>[0] = {
    experienceAssets: game.assets, useWebShopping: false,
    say: (s, l, sources) => game.say(s, l, sources), warp: sp => game.warp(sp), areaId: () => game.player.areaId,
    playerPosition: () => game.player, setPhoneOwned: o => game.phone.setOwned(o), changeMoney: d => game.assets.changeMoney(d).ok,
    screenPinStrength: () => game.phone.screenPinStrength,
    softwareUpdate: () => game.phone.softwareUpdate, memoLinkProgress: () => game.phone.memoLinkProgress,
    addItem: id => game.assets.addItem(id, 1).ok, money: () => game.assets.moneyYen,
    itemCount: id => game.assets.quantity(id), notice: () => undefined,
    present: p => { presented.push({ ...(p as object), spoken: dialogLines.length } as never); return true; },
    deliverMail: (id, mail) => { mails.push(id); game.phone.deliverMail({ ...mail, links: mail.links?.map(link => ({ ...link })), id, atMs: 1_000 }); },
  };
  story.attach(host);
  const dialogLines: string[] = [];
  const closeDialogs = () => { for (let i = 0; i < 50 && game.dialog; i++) { dialogLines.push(...game.dialog.lines); game.action(); } };
  const tick = (dt = 0.1) => story.tick(dt, !game.dialog && !life.pending);
  const goToSchool = () => {
    const areaId = STORY_PLACES.juniorHigh.areaIds[0];
    const area = game.world.areas.get(areaId)!;
    for (let y = 1; y < area.height; y++) for (let x = 1; x < area.width; x++) {
      if (canStand(area, feetAtTile(x, y).x, feetAtTile(x, y).y) && game.warp({ areaId, x, y, facing: 'up' })) return;
    }
    throw new Error('cannot stand in school');
  };
  const setPin = (digits: string) => {
    const phone = game.phone;
    phone.open(); phone.launch('settings');
    expect(phone.configureScreenPin(pinId(digits))).toBe(true);
    phone.close();
  };
  return { life, story, game, presented, mails, dialogLines, closeDialogs, tick, goToSchool, setPin };
}

/** The player has finished everything before the break-time event and is about to enter the school. */
function atBreakTime(saved?: ReturnType<StoryDirector['save']>) {
  const seed = setup();
  const raw = { ...seed.story.save(), phase: 'stage' as const, stageIndex: 0, stepsDone: [...BEFORE] };
  const t = setup(saved ?? raw);
  expect(t.story.currentStep?.eventId).toBe(JH_PIN_PEEK_ID);
  return t;
}

function runEvent(t: ReturnType<typeof setup>) {
  t.goToSchool();
  for (let i = 0; i < 12; i++) { t.tick(0.1); t.closeDialogs(); }
}

describe('guessable screen PINs', () => {
  it('flags repeats, runs, abab and year-like numbers, and keeps ordinary numbers strong', () => {
    for (const weak of ['0000', '1111', '1234', '4321', '2345', '9876', '0123', '7890', '1212', '4545', '2020', '1999']) {
      expect(isGuessablePin(pinId(weak)), weak).toBe(true);
    }
    for (const strong of ['7306', '4829', '5180', '2468', '3917']) expect(isGuessablePin(pinId(strong)), strong).toBe(false);
  });
  it('reports only the strength, with unset and deferred phones treated as no lock', () => {
    expect(screenPinStrength(undefined)).toBe('none');
    expect(screenPinStrength('setup')).toBe('none');
    expect(screenPinStrength('deferred')).toBe('none');
    expect(screenPinStrength(pinId('0000'))).toBe('weak');
    expect(screenPinStrength(pinId('7306'))).toBe('strong');
    expect(screenPinStrength('pin-0-0')).toBe('strong');
  });
});

describe('break-time phone peek', () => {
  it('opens a weak-PIN phone: privacy damage with a risky verdict and a way to recover', () => {
    const t = atBreakTime();
    t.setPin('0000');
    runEvent(t);
    expect(t.story.choices[JH_PIN_PEEK_ID]).toBe('weak');
    expect(t.story.stepsDone).toContain(JH_PIN_PEEK_ID);
    expect(t.life.state.experienced(JH_PIN_PEEK_ID)).toBe(true);
    const card = t.presented.find(item => item.kind === 'security');
    expect(card?.report).toMatchObject({ verdict: 'risky', damage: true });
    const text = t.dialogLines.join('\n');
    expect(text).toContain('トーク画面');
    expect(text).toContain('暗証番号を変える');
    expect(text).toContain('先生に相談');
    expect(text).not.toMatch(/いたずら|イタズラ|ただの冗談/);
  });

  it('treats a phone without a lock the same as the weak side, with its own result', () => {
    const t = atBreakTime();
    runEvent(t);
    expect(t.story.choices[JH_PIN_PEEK_ID]).toBe('none');
    expect(t.presented.find(item => item.kind === 'security')?.report).toMatchObject({ verdict: 'risky', damage: true });
  });

  it('cannot open a phone with a hard-to-guess PIN, and the story continues normally', () => {
    const t = atBreakTime();
    t.setPin('7306');
    runEvent(t);
    expect(t.story.choices[JH_PIN_PEEK_ID]).toBe('strong');
    expect(t.story.stepsDone).toContain(JH_PIN_PEEK_ID);
    expect(t.presented.find(item => item.kind === 'security')?.report).toMatchObject({ verdict: 'safe', damage: false });
    expect(t.dialogLines.join('\n')).toContain('ロックは外れなかった');
    expect(t.story.currentStep?.eventId).not.toBe(JH_PIN_PEEK_ID);
  });

  it('judges the latest PIN at the time of the event, not the one chosen at setup', () => {
    const t = atBreakTime();
    t.setPin('1234');
    t.setPin('4829');
    runEvent(t);
    expect(t.story.choices[JH_PIN_PEEK_ID]).toBe('strong');
    const reverse = atBreakTime();
    reverse.setPin('4829');
    reverse.setPin('1111');
    runEvent(reverse);
    expect(reverse.story.choices[JH_PIN_PEEK_ID]).toBe('weak');
  });

  it('starts only after a "days later" scene, not in the same sitting as the step before it', () => {
    const t = atBreakTime();
    t.goToSchool();
    let doneWhenTimeShown: boolean | undefined;
    for (let i = 0; i < 20; i++) {
      t.tick(0.1);
      if (doneWhenTimeShown === undefined && t.presented.length) doneWhenTimeShown = t.story.stepsDone.includes(JH_PIN_PEEK_ID);
      t.closeDialogs();
    }
    // 直前の出来事の続きでは始まらず、まず日付が進んだ場面が出る。その時点では、まだ起きていない。
    expect(doneWhenTimeShown).toBe(false);
    expect(t.presented[0].kind).toBe('time');
    expect(t.story.stepsDone).toContain(JH_PIN_PEEK_ID);
    expect(t.presented.slice(0, 2).map(p => p.kind)).toEqual(['time', 'security']);
    // 判定カードは、休み時間の会話を読んだあとに出る（日付の場面の直後でも順序は変わらない）。
    expect(t.presented[1].spoken).toBeGreaterThan(0);
  });

  it('happens once, including after a reload', () => {
    const t = atBreakTime();
    t.setPin('0000');
    runEvent(t);
    const lines = t.dialogLines.length;
    for (let i = 0; i < 5; i++) { t.tick(1); t.closeDialogs(); }
    expect(t.dialogLines.length).toBe(lines);
    expect(t.presented.filter(item => item.kind === 'security')).toHaveLength(1);
    const resumed = setup(structuredClone(t.story.save()));
    resumed.setPin('7306');
    resumed.goToSchool();
    for (let i = 0; i < 12; i++) { resumed.tick(0.1); resumed.closeDialogs(); }
    expect(resumed.dialogLines).toHaveLength(0);
    expect(resumed.story.choices[JH_PIN_PEEK_ID]).toBe('weak');
  });

  it('never writes the PIN into the saved story, the life record or the review mail', () => {
    const t = atBreakTime();
    t.setPin('7306');
    runEvent(t);
    const stored = JSON.stringify([t.story.save(), t.life.state.toJSON(), JH_PIN_PEEK_REGISTRATION.mail, t.dialogLines, t.mails]);
    expect(stored).not.toContain('7306');
    expect(stored).not.toContain(pinId('7306'));
    for (const mail of JH_PIN_PEEK_REGISTRATION.mail ?? []) expect(mail.body).not.toMatch(/\d{4}/);
    expect(t.mails.some(id => id.startsWith(`${JH_PIN_PEEK_ID}.review.`))).toBe(true);
  });

  it('does not wake the event for an old save that is already past this period', () => {
    const seed = setup();
    const layoutIds = STORY_EXPERIENCES.layout.stages[0].steps.map(step => step.eventId);
    const next = layoutIds[layoutIds.indexOf(JH_PIN_PEEK_ID) + 1];
    const features = (seed.story.save().stepFeatures ?? []).filter(feature => feature !== 'jh-pin-peek-v1');
    const raw = { ...seed.story.save(), phase: 'stage', stageIndex: 0, stepRevision: 6, stepFeatures: features,
      stepsDone: [...BEFORE, next] };
    const parsed = parseStorySave(raw, STORY_EXPERIENCES.layout)!;
    expect(parsed.stepsDone).toContain(JH_PIN_PEEK_ID);
    const t = setup(parsed as never);
    expect(t.story.currentStep?.eventId).not.toBe(JH_PIN_PEEK_ID);
  });
});
