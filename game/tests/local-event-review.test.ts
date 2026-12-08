import { describe, expect, it } from 'vitest';
import { LOCAL_EVENT_REVIEW_SCENES, localEventReviewScene } from '../src/app/local-event-review-catalog';
import { beginLocalEventReview } from '../src/app/local-event-review';
import { createReviewSave, reviewSaveKey, seedLocalReview } from '../src/app/local-review-fixtures';
import { activeSaveKey } from '../src/app/save-slot';
import { SAVE_KEY, type SaveStorage } from '../src/app/local-save';
import { LifeEventDirector } from '../src/events/director';
import { Game } from '../src/session/game';
import { StoryDirector } from '../src/story/director';
import { STORY_EVENTS } from '../src/story/events';
import { OPTIONAL_STORY_EVENTS } from '../src/story/optional';
import { parseStorySave, type StorySave } from '../src/story/state';
import { buildWorld, findPath } from '../src/world';
import { DIR, type Facing } from '../src/core/coords';
import { canStand } from '../src/map/explorer';
import { interactionFacing } from '../src/world/runtime';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { activeExperiencePlacements, installExperiencePlacements } from '../src/story/experience/registry';

const world = buildWorld();
const noticeReviews: Record<string, { subject: string; body: string }> = {
  'event-jh-os-update': { subject: 'ソフトウェアアップデートのお知らせ', body: '「設定」から「ソフトウェアアップデート」' },
  'event-jh-app-permission': { subject: 'フレンド招待とランキングのお知らせ', body: 'アプリ内' },
  'event-hs-contact-spam': { subject: 'あなたの番号から当選SMS', body: 'メモリンクの「設定」から「追加機能の権限」' },
  'event-univ-secret-question': { subject: 'パスワードが再設定されました', body: 'Web で「PicDays 復旧」と検索' },
  'event-univ-shared-pc-aftermath': { subject: 'PicDays の投稿を見たよ', body: '投稿とログイン中の端末を確認' },
};
function setup(id: typeof LOCAL_EVENT_REVIEW_SCENES[number]['id'], savedState?: StorySave) {
  const saved = createReviewSave(world, id);
  if (savedState) saved.story = savedState;
  const game = new Game(world, { save: saved });
  const life = new LifeEventDirector(STORY_EVENTS);
  const story = StoryDirector.resume(parseStorySave(saved.story)!, life);
  story.attach({
    say: (speaker, lines, sources) => game.say(speaker, lines, sources), warp: spawn => game.warp(spawn),
    areaId: () => game.player.areaId, setPhoneOwned: owned => game.phone.setOwned(owned),
    changeMoney: amount => game.assets.changeMoney(amount).ok, addItem: () => true,
    money: () => game.assets.moneyYen, itemCount: () => 0, notice: () => {},
    deliverMail: (id, mail) => { game.phone.deliverMail({ ...mail, links: undefined, id, atMs: 1_000 }); },
  });
  return { game, life, story };
}

describe('direct review of one event', () => {
  it.each([
    ['hs-career', 'high-school', 'story.hs.career', 'school.high.teacher', 'high-school-career-interior'],
    ['univ-career', 'university', 'story.univ.job-hunt.briefing', 'univ.career.senior', 'university-career-interior'],
    ['university', 'university', undefined, 'school.university.circle', 'university-lounge-interior'],
    ['later-reunion', 'later', 'story.later.reunion', 'optional.cafe.friend', 'neighbor-shop-cafe-interior'],
  ] as const)('starts %s in the real actor room with a clear route to the conversation', (id, stageId, stepId, eventKey, areaId) => {
    const reviewWorld = buildWorld(), saved = createReviewSave(reviewWorld, id), life = new LifeEventDirector(STORY_EVENTS);
    installExperiencePlacements(reviewWorld, activeExperiencePlacements(STORY_EXPERIENCES.placements, { stageId, stepId }, life.state));
    const game = new Game(reviewWorld, { save: saved }), area = game.area;
    expect(saved.areaId).toBe(areaId);
    expect(game.player.x).toBe(saved.x); expect(game.player.y).toBe(saved.y);
    expect(canStand(area, game.player.x, game.player.y)).toBe(true);
    const actor = area.interactions.find(item => item.eventKey === eventKey);
    expect(actor).toBeDefined();
    const from = { x: Math.floor(game.player.x / 16), y: Math.floor((game.player.y - 4) / 16) };
    const approaches = (Object.keys(DIR) as Facing[]).map(facing => ({
      x: actor!.x - DIR[facing].dx, y: actor!.y - DIR[facing].dy, facing,
    })).filter(point => interactionFacing(area, point.x, point.y, point.facing)?.id === actor!.id);
    expect(approaches.some(point => findPath(area, from, point) !== null)).toBe(true);
    expect(area.portalAt.has(from.y * area.width + from.x)).toBe(false);
  });

  it('covers exactly the added optional events and gives every scene a distinct isolated save key', () => {
    const optional = LOCAL_EVENT_REVIEW_SCENES.filter(scene => scene.group === 'optional');
    expect(optional.map(scene => scene.eventId).sort()).toEqual(OPTIONAL_STORY_EVENTS.map(item => item.event.id).sort());
    expect(new Set(LOCAL_EVENT_REVIEW_SCENES.map(scene => scene.id)).size).toBe(LOCAL_EVENT_REVIEW_SCENES.length);
    for (const scene of LOCAL_EVENT_REVIEW_SCENES) {
      expect(activeSaveKey(`?localReview=${scene.id}`)).toBe(reviewSaveKey(scene.id));
      expect(reviewSaveKey(scene.id)).not.toBe(SAVE_KEY);
    }
    expect(localEventReviewScene('event-unknown')).toBeUndefined();
  });

  it.each(LOCAL_EVENT_REVIEW_SCENES.filter(scene => !Object.hasOwn(noticeReviews, scene.id)))(
    'starts $title at its introduction and records the ordinary choice without walking or waiting', scene => {
    const { game, life, story } = setup(scene.id);
    const position = { ...game.player }, elapsed = story.save().stepElapsed;
    expect(game.player.areaId).toBe(scene.areaId);
    expect(beginLocalEventReview(game, story, scene)).toBe(true);
    expect(game.dialog?.index).toBe(0);
    const intro = STORY_EVENTS.find(event => event.id === scene.eventId)!.intro;
    expect(game.dialog?.lines).toEqual(intro.map(line => typeof line === 'string' ? line : line.text));
    intro.forEach((line, index) => {
      if (typeof line !== 'string') expect(game.dialog?.sources?.[index]).toEqual({ voice: line.voice, speaker: line.speaker });
    });
    expect(life.pending?.event.id).toBe(scene.eventId);
    expect(game.player).toEqual(position);
    expect(story.save().stepElapsed).toBe(elapsed);
    const outcome = life.choose(life.pending!.event.choices![0].id)!;
    story.onLifeOutcome(outcome);
    expect(story.choices[scene.eventId]).toBe(outcome.choice.id);
    const resumed = setup(scene.id, story.save());
    expect(beginLocalEventReview(resumed.game, resumed.story, scene)).toBe(false);
    expect(resumed.life.pending).toBeNull();
  });

  it('only skips the choice for the explicitly supported notice reviews', () => {
    expect(LOCAL_EVENT_REVIEW_SCENES.filter(scene => scene.noticeOnly).map(scene => scene.id).sort())
      .toEqual(Object.keys(noticeReviews).sort());
    for (const [id, expected] of Object.entries(noticeReviews)) {
      const scene = localEventReviewScene(id)!;
      const { game, life, story } = setup(scene.id);
      expect(beginLocalEventReview(game, story, scene)).toBe(true);
      expect(life.pending).toBeNull();
      expect(game.dialog).toBeNull();
      expect(story.choices[scene.eventId]).toBeUndefined();
      const notice = game.phone.mails.find(mail => mail.id === `story.${scene.eventId}`);
      expect(notice).toMatchObject({ subject: expected.subject, read: false });
      expect(notice?.body).toContain(expected.body);
      expect(beginLocalEventReview(game, story, scene)).toBe(false);
    }
  });

  it('can replay a different choice from a new review fixture while preserving the first scene data', () => {
    const scene = LOCAL_EVENT_REVIEW_SCENES[0], first = setup(scene.id);
    beginLocalEventReview(first.game, first.story, scene);
    first.story.onLifeOutcome(first.life.choose(first.life.pending!.event.choices![0].id)!);
    const preserved = first.story.save(), second = setup(scene.id);
    beginLocalEventReview(second.game, second.story, scene);
    second.story.onLifeOutcome(second.life.choose(second.life.pending!.event.choices![1].id)!);
    expect(second.story.choices[scene.eventId]).not.toBe(preserved.choices[scene.eventId]);
    expect(first.story.save()).toEqual(preserved);
  });

  it('seeds all event slots without reading or writing the ordinary save and preserves reloads', () => {
    const values = new Map([[SAVE_KEY, 'ordinary-save-sentinel']]);
    const reads: string[] = [];
    const storage: SaveStorage = { getItem: key => { reads.push(key); return values.get(key) ?? null; },
      setItem: (key, value) => { values.set(key, value); }, removeItem: key => { values.delete(key); } };
    for (const scene of LOCAL_EVENT_REVIEW_SCENES) {
      const query = `?localReview=${scene.id}`, options = { hostname: 'localhost', storage: () => storage };
      expect(seedLocalReview(world, query, options)).toBe('created');
      const raw = values.get(reviewSaveKey(scene.id));
      expect(seedLocalReview(world, query, options)).toBe('existing');
      expect(values.get(reviewSaveKey(scene.id))).toBe(raw);
    }
    expect(values.get(SAVE_KEY)).toBe('ordinary-save-sentinel');
    expect(reads).not.toContain(SAVE_KEY);
    expect(seedLocalReview(world, '?localReview=event-unknown', { hostname: 'localhost', storage: () => storage })).toBe('not-requested');
    expect(seedLocalReview(world, `?localReview=${LOCAL_EVENT_REVIEW_SCENES[0].id}`, { hostname: 'game.example', storage: () => storage })).toBe('not-requested');
  });
});
