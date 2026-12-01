import { describe, expect, it, vi } from 'vitest';
import { LocalSaveStore, SAVE_KEY, type SaveStorage } from '../src/app/local-save';
import { LifeEventDirector } from '../src/events/director';
import { validateLifeEvents, type LifeEventDef } from '../src/events/life-events';
import { LifeState, readLifeRollSeed } from '../src/events/life-state';
import { deterministicPercent, LIFE_TUNING } from '../src/life';
import { parseSave } from '../src/state/save';
import { STORY_ADVANCE_EVENT, STORY_ADVANCE_GO, STORY_BEDROOM, STORY_BED_KEY, STORY_BIKE } from '../src/story/config';
import { StoryDirector } from '../src/story/director';
import { STORY_EVENTS, STORY_EVALUATION_EVENTS } from '../src/story/events';
import { OPTIONAL_STORY_EVENTS } from '../src/story/optional';
import { evaluateLife } from '../src/story/score';
import { newStoryState, parseStorySave } from '../src/story/state';
import { buildWorld } from '../src/world';
import damaged from './fixtures/life-foundation/damaged.json';
import oldLife from './fixtures/life-foundation/life-v1.json';
import storyV1 from './fixtures/life-foundation/story-v1.json';
import storyV2 from './fixtures/life-foundation/story-v2.json';
import { admissionCheck, CHECK_ID, CLASSMATE, foundationDemoEvents, sharedStudy } from './fixtures/life-foundation/demo-events';

const world = buildWorld();
const app = foundationDemoEvents[1];
const retry = foundationDemoEvents[2];
const origin = { areaId: 'town-main' };
const seedFor = (threshold: number): number => {
  let seed = 0;
  while (deterministicPercent(seed, CHECK_ID) !== threshold) seed++;
  return seed;
};

class MemoryStorage implements SaveStorage {
  values = new Map<string, string>();
  failKey = '';
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  setItem(key: string, value: string): void {
    if (key === this.failKey) throw new Error('storage full');
    this.values.set(key, value);
  }
  removeItem(key: string): void { this.values.delete(key); }
}

function seedStorage(raw: unknown, makeSeed: () => number) {
  const storage = new MemoryStorage();
  storage.setItem(SAVE_KEY, JSON.stringify(raw));
  const newStore = () => new LocalSaveStore(SAVE_KEY, () => storage, () => 100, makeSeed);
  return { storage, newStore };
}

function migrate(store: LocalSaveStore) {
  const inspection = store.inspect(world);
  if (inspection.kind !== 'valid') throw new Error(`Invalid test save: ${inspection.kind}`);
  return store.migrateLife(inspection);
}

describe('life progress and decision contracts', () => {
  it('grows abilities and keeps typed relationship conditions and shared memories across serialized state', () => {
    const life = new LifeState();
    expect(life.ability('study')).toBe(0);
    const changes = life.apply([
      { kind: 'ability', ability: 'study', gain: 'large', reason: sharedStudy.label },
      { kind: 'relationship', personId: CLASSMATE, gain: 'large', memory: sharedStudy, reason: sharedStudy.label },
      { kind: 'relationship', personId: CLASSMATE, memory: sharedStudy, reason: sharedStudy.label },
    ]);
    expect(changes).toHaveLength(2);
    expect(changes[0]).toEqual({ kind: 'ability', ability: 'study', delta: 3, reason: sharedStudy.label });
    const resumed = LifeState.from(JSON.parse(JSON.stringify(life.toJSON())));
    expect(resumed.relationship(CLASSMATE)).toEqual({ points: 3, level: 'familiar', memories: [sharedStudy] });
    expect(resumed.meets([{ kind: 'relationship', personId: CLASSMATE, minLevel: 'familiar' },
      { kind: 'shared-memory', personId: CLASSMATE, memoryId: sharedStudy.id }])).toBe(true);
    expect(resumed.meets([{ kind: 'relationship', personId: CLASSMATE, minLevel: 'trusted' }])).toBe(false);
    expect(resumed.changeHistory()).toEqual(changes);
  });

  it('uses the displayed odds before applying common effects and does not change a settled application', () => {
    const life = new LifeState({ rollSeed: seedFor(46) });
    const director = new LifeEventDirector(foundationDemoEvents, life);
    director.begin(app.id, origin);
    expect(life.previewCheck(admissionCheck)).toMatchObject({ probability: 45 });
    const before = life.toJSON();
    expect(director.choose('defer')).toMatchObject({ deferred: true });
    expect(life.toJSON()).toEqual(before);
    expect(life.experienced(app.id)).toBe(false);

    director.begin(app.id, origin);
    const result = director.choose('apply')!;
    expect(result.check).toMatchObject({ probability: 45, threshold: 46, succeeded: false, routeId: 'general', choiceId: 'apply' });
    expect(result.lines).toEqual(['出願を受け付けました。']);
    expect(life.ability('study')).toBe(1);
    expect(life.previewCheck(admissionCheck).probability).toBe(48);

    const restored = LifeState.from(JSON.parse(JSON.stringify(life.toJSON())));
    const sameDecision = new LifeEventDirector(foundationDemoEvents, restored);
    sameDecision.begin(app.id, origin);
    expect(sameDecision.choose('general')).toMatchObject({ check: result.check, replayed: true, choice: { id: 'apply' } });
    expect(restored.toJSON()).toEqual(life.toJSON());
    const beforeDecision = new LifeEventDirector(foundationDemoEvents, LifeState.from(before));
    beforeDecision.begin(app.id, origin);
    expect(beforeDecision.choose('apply')?.check).toEqual(result.check);
  });

  it('shares a threshold across courses while allowing different contributions and clamps the displayed total', () => {
    const life = new LifeState({ rollSeed: seedFor(60) });
    for (let i = 0; i < 10; i++) life.apply([{ kind: 'ability', ability: 'study', gain: 'large', reason: '復習' }]);
    const academic = life.previewCheck(admissionCheck);
    const differentCourse = app.choices![1].check!;
    expect(academic.probability).toBe(80);
    expect(life.previewCheck(differentCourse).probability).toBe(45);
    const capped = life.previewCheck({ ...admissionCheck, base: 'approachable', help: [],
      preparation: [{ flag: 'prepared', label: '対策済み', bonus: 'large' }] });
    life.apply([{ kind: 'flag', flag: 'prepared' }]);
    const withPrep = life.previewCheck({ ...admissionCheck, base: 'approachable',
      preparation: [{ flag: 'prepared', label: '対策済み', bonus: 'large' }] });
    expect(capped.probability).toBe(90);
    expect(withPrep.probability).toBe(LIFE_TUNING.check.maximum);
    expect(withPrep.contributions.reduce((sum, part) => sum + part.points, 0)).toBe(withPrep.probability);
    expect(withPrep.contributions.at(-1)).toMatchObject({ kind: 'adjustment', points: -5 });

    const copy = LifeState.from(life.toJSON());
    const academicResult = life.resolveCheck(admissionCheck);
    const otherResult = copy.resolveCheck(differentCourse);
    expect(academicResult.threshold).toBe(otherResult.threshold);
    expect(academicResult.succeeded).toBe(true);
    expect(otherResult.succeeded).toBe(false);
  });

  it('offers the next attempt only after recorded failure, including when the route ID also occurs on success', () => {
    const firstFailure = new LifeState({ rollSeed: seedFor(90) });
    const life = new LifeEventDirector(foundationDemoEvents, firstFailure);
    expect(life.begin(retry.id, origin)).toBeNull();
    const attemptTwo = retry.choices![0].check!;
    expect(() => firstFailure.resolveCheck(attemptTwo)).toThrow(/前回の不合格/);
    life.begin(app.id, origin);
    expect(life.choose('apply')?.check).toMatchObject({ succeeded: false, routeId: 'general' });
    expect(life.meetsConditions(retry.id)).toBe(true);
    expect(life.begin(retry.id, origin)).toBeDefined();
    expect(life.choose('apply')?.check).toMatchObject({ attempt: 2, threshold: deterministicPercent(seedFor(90), CHECK_ID, 2) });
    expect(firstFailure.checkResult(CHECK_ID, 1)).toMatchObject({ succeeded: false, routeId: 'general' });

    const firstSuccess = new LifeEventDirector(foundationDemoEvents, new LifeState({ rollSeed: seedFor(0) }));
    firstSuccess.begin(app.id, origin);
    expect(firstSuccess.choose('general')?.check).toMatchObject({ succeeded: true, routeId: 'general' });
    expect(firstSuccess.meetsConditions(retry.id)).toBe(false);
    expect(firstSuccess.begin(retry.id, origin)).toBeNull();
  });

  it('rejects dead ends and security dependencies on abilities, relationships or chance', () => {
    const choice = app.choices![0];
    expect(() => new LifeEventDirector([{ ...app, choices: [{ ...choice, check: { ...admissionCheck, failure: undefined } },
      app.choices![1]] } as unknown as LifeEventDef])).toThrow(/失敗時の進路/);
    expect(validateLifeEvents([{ ...app, choices: [{ ...choice, check: { ...admissionCheck, failure: admissionCheck.success } },
      app.choices![1]] }])).toContainEqual(expect.stringContaining('別の進路'));
    expect(validateLifeEvents([{ ...app, category: 'security',
      when: [{ kind: 'relationship', personId: CLASSMATE, minLevel: 'met' }] }])).toEqual(expect.arrayContaining([
      expect.stringContaining('セキュリティイベントに人生判定'), expect.stringContaining('セキュリティイベントに能力'),
      expect.stringContaining('セキュリティイベントに人物別の関係'),
    ]));
    expect(validateLifeEvents([{ ...foundationDemoEvents[0], choices: [
      { ...foundationDemoEvents[0].choices![0], defer: true }, foundationDemoEvents[0].choices![1],
    ] }])).toContainEqual(expect.stringContaining('準備に戻る選択に判定や効果'));
    expect(validateLifeEvents(foundationDemoEvents)).toEqual([]);
  });

  it('keeps security scoring independent of growth, help and progression results', () => {
    const compared = [new LifeState({ rollSeed: seedFor(0) }), new LifeState({ rollSeed: seedFor(99) })];
    compared[0].apply([{ kind: 'ability', ability: 'study', gain: 'large', reason: '復習' },
      { kind: 'relationship', personId: CLASSMATE, gain: 'large', memory: sharedStudy, reason: sharedStudy.label }]);
    expect(compared.map(life => life.resolveCheck(admissionCheck).succeeded)).toEqual([true, false]);
    const event = STORY_EVALUATION_EVENTS.find(item => item.id === 'story.jh.first-account')!;
    const choices = { [event.id]: event.choices![0].id };
    const result = compared.map((life, i) => {
      const reloaded = LifeState.from(life.toJSON());
      expect(reloaded.checkResult(CHECK_ID)).toBeDefined();
      return evaluateLife(choices, 1000 * (i + 1), STORY_EVALUATION_EVENTS).security;
    });
    expect(result[0]).toEqual(result[1]);
  });
});

describe('game save migration and recovery', () => {
  it.each([storyV1, storyV2])('keeps story v$v and its existing choice without inventing an admission', fixture => {
    const data = parseSave(fixture, world)!;
    expect(data.assets?.moneyYen).toBe(fixture.assets.moneyYen);
    expect(data.phone?.owned).toBe(true);
    const story = parseStorySave(data.story)!;
    expect(story).toMatchObject({ v: 2, phase: 'stage', stageIndex: 1, choices: fixture.story.choices });
    expect(story.stepsDone).toEqual(fixture.story.v === 1 ? [] : fixture.story.stepsDone);
    expect(LifeState.from(data.life).checkResult(CHECK_ID)).toBeUndefined();
  });

  it('preserves legacy stats and repairs corrupt v1 fields independently', () => {
    expect(LifeState.from(oldLife).toJSON()).toEqual(oldLife);
    const state = LifeState.from(damaged);
    expect(state.stat('friendship')).toBe(3);
    expect(state.flag('prepared')).toBe(true);
    expect(state.ability('study')).toBe(LIFE_TUNING.ability.maximum);
    expect(state.ability('fitness')).toBe(0);
    expect(state.ability('living')).toBe(0);
    expect(state.relationship(CLASSMATE)).toMatchObject({ level: 'trusted', memories: [sharedStudy] });
    expect(state.checkResult('admission')).toMatchObject({ succeeded: false, routeId: 'general' });
    expect(state.checkResult('wrong')).toBeUndefined();
    expect(state.history).toEqual(oldLife.history);
  });

  it('issues a seed once for each independent old profile, including when the seed is zero', () => {
    const worlds = [storyV1, storyV2].map((fixture, i) => {
      const makeSeed = vi.fn(() => 298 * i);
      return { ...seedStorage(fixture, makeSeed), makeSeed };
    });
    for (const [i, slot] of worlds.entries()) {
      for (let read = 0; read < 2; read++) expect(readLifeRollSeed(migrate(slot.newStore()).data.life)).toBe(298 * i);
      expect(slot.makeSeed).toHaveBeenCalledTimes(1);
    }
  });

  it('keeps one seed across several unlabelled generations and after a partial migration write', () => {
    const makeSeed = vi.fn(() => 3824);
    const { storage, newStore } = seedStorage({ ...storyV2, life: damaged }, makeSeed);
    const store = newStore();
    const generations = [storyV1, { ...storyV2, assets: { ...storyV2.assets, moneyYen: 18_900 } }];
    const rawPoints = generations.map((data, i) => ({ id: String(i), createdAt: 50 + i, raw: JSON.stringify(data) }));
    storage.setItem(store.recoveryKey, JSON.stringify({ v: 1, points: rawPoints }));
    storage.failKey = SAVE_KEY;
    const original = storage.getItem(SAVE_KEY);
    expect(migrate(store).failure).toBe('storage');
    expect(storage.getItem(SAVE_KEY)).toBe(original);
    storage.failKey = '';
    const active = migrate(newStore());
    expect(readLifeRollSeed(active.data.life)).toBe(3824);
    expect(LifeState.from(active.data.life).stat('friendship')).toBe(3);
    expect(makeSeed).toHaveBeenCalledTimes(1);
    expect(newStore().history().map(({ raw, lifeRollSeed }) => [raw, lifeRollSeed])).toEqual(
      rawPoints.map(point => [point.raw, 3824]));
    for (const point of rawPoints) {
      expect(newStore().restore(point.id, world)).toMatchObject({ ok: true });
      const restored = migrate(newStore()).data;
      expect(readLifeRollSeed(restored.life)).toBe(3824);
      expect(restored.assets?.moneyYen).toBe(JSON.parse(point.raw).assets.moneyYen);
    }
    expect(makeSeed).toHaveBeenCalledTimes(1);
  });

  it.each([SAVE_KEY, `${SAVE_KEY}.recovery-v1`])('retries a failed %s write in the same session with the same seed', failKey => {
    const makeSeed = vi.fn(() => 647);
    const { storage, newStore } = seedStorage(storyV2, makeSeed);
    const store = newStore();
    const firstBytes = storage.getItem(SAVE_KEY);
    storage.failKey = failKey;
    const first = migrate(store);
    expect(first.failure).toBe(failKey === SAVE_KEY ? 'storage' : 'backup');
    expect(readLifeRollSeed(first.data.life)).toBe(647);
    expect(storage.getItem(SAVE_KEY)).toBe(firstBytes);

    const played = LifeState.from(first.data.life);
    played.apply([{ kind: 'ability', ability: 'fitness', gain: 'small', reason: '公園で鬼ごっこ' }]);
    played.record('sample.park-play', 'tag');
    storage.failKey = '';
    const migrated = migrate(store);
    expect(migrated.failure).toBeUndefined();
    expect(readLifeRollSeed(migrated.data.life)).toBe(647);
    expect(store.save({ ...migrated.data, life: played.toJSON() }, true).ok).toBe(true);
    const reloaded = migrate(newStore()).data;
    expect(LifeState.from(reloaded.life).toJSON()).toEqual(played.toJSON());
    expect(makeSeed).toHaveBeenCalledTimes(1);
  });

  it('keeps a replacement in another tab after a migration write failure', () => {
    const { storage, newStore } = seedStorage(storyV2, () => 29);
    const store = newStore();
    const inspected = store.inspect(world);
    if (inspected.kind !== 'valid') throw new Error('The original save must be readable');
    storage.failKey = SAVE_KEY;
    expect(store.migrateLife(inspected).failure).toBe('storage');
    storage.failKey = '';
    const other = JSON.stringify({ ...storyV1, life: { v: 99 } });
    storage.setItem(SAVE_KEY, other);
    expect(store.migrateLife(inspected).failure).toBe('changed');
    expect(storage.getItem(SAVE_KEY)).toBe(other);
  });

  it('blocks a newer life version and leaves the original assets, phone and story bytes in place', () => {
    const future = { ...storyV2, life: { v: 99, progress: { rollSeed: 99 } } };
    const { storage, newStore } = seedStorage(future, () => 1);
    const store = newStore();
    expect(parseSave(future, world)).toMatchObject({ assets: future.assets, phone: future.phone, story: future.story, life: future.life });
    expect(store.inspect(world)).toMatchObject({ kind: 'blocked', reason: 'unsupported' });
    expect(store.save(parseSave(storyV1, world)!)).toEqual({ ok: false, reason: 'unsupported' });
    expect(storage.getItem(SAVE_KEY)).toBe(JSON.stringify(future));
  });
});

it('reports the definition mix and the events experienced on one representative full route', () => {
  const life = new LifeEventDirector(STORY_EVENTS);
  const story = StoryDirector.resume({ ...newStoryState(), phase: 'stage', bikeChoice: 'site-a', choices: {
    [STORY_BIKE.eventId]: 'site-a',
  } }, life);
  life.state.record(STORY_BIKE.eventId, 'site-a');
  let areaId = STORY_BEDROOM.areaId;
  const triedOptional = new Set<string>();
  story.attach({ say: () => true, warp: spawn => { areaId = spawn.areaId; return true; }, areaId: () => areaId,
    setPhoneOwned: () => {}, changeMoney: () => true, addItem: () => true, money: () => 1_000,
    itemCount: () => 0, notice: () => {}, deliverMail: () => {}, showResult: () => {} });
  for (let i = 0; i < 500 && story.phase !== 'finished'; i++) {
    if (life.pending) {
      const choice = life.pending.event.id === STORY_ADVANCE_EVENT ? STORY_ADVANCE_GO : life.pending.event.choices![0].id;
      story.onLifeOutcome(life.choose(choice)!);
      continue;
    }
    if (story.phase === 'stage') {
      const optional = OPTIONAL_STORY_EVENTS.find(item => item.stageIds.includes(story.stage.id));
      if (optional && !triedOptional.has(story.stage.id)) {
        triedOptional.add(story.stage.id);
        story.onMapEvent({ type: 'interact', areaId: optional.areaId, interactionId: optional.eventKey, eventKey: optional.eventKey });
        if (life.pending) continue;
      }
      const step = story.currentStep;
      if (step?.trigger.kind === 'place') areaId = step.trigger.place.areaIds[0];
    }
    if (story.phase === 'milestone' && !life.state.history.filter(e => e.eventId === STORY_ADVANCE_EVENT).at(story.save().stageIndex)) {
      areaId = STORY_BEDROOM.areaId;
      story.onMapEvent({ type: 'interact', areaId, interactionId: 'bed', eventKey: STORY_BED_KEY });
      if (life.pending) continue;
    }
    story.tick(600, true);
  }
  expect(story.phase).toBe('finished');
  const catalog = new Map(STORY_EVENTS.map(event => [event.id, event.category]));
  const count = (ids: Iterable<string>) => {
    const counts = { daily: 0, security: 0 };
    for (const id of ids) {
      const category = catalog.get(id);
      if (category && id !== STORY_ADVANCE_EVENT) counts[category]++;
    }
    return counts;
  };
  const definitions = count(catalog.keys());
  const playthrough = count(life.state.history.map(entry => entry.eventId));
  const ratio = (name: string, result: ReturnType<typeof count>) => {
    const dailyPct = Math.round(100 * result.daily / (result.daily + result.security));
    return `${name}: 日常 ${result.daily} / セキュリティ ${result.security}（${dailyPct}:${100 - dailyPct}）`;
  };
  console.info(ratio('定義数', definitions));
  console.info(ratio('代表一周（必須と各年代の任意1件）', playthrough));
  expect(definitions.daily + definitions.security).toBe(catalog.size - 1);
  expect(playthrough.daily).toBeGreaterThan(0);
  expect(playthrough.security).toBeGreaterThan(0);
  expect(life.state.history.some(entry => entry.eventId.startsWith('story.optional.'))).toBe(true);
});
