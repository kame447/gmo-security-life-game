import type { LifeState } from '../events/life-state';
import type { InteractionDef } from '../core/types';
import type { StoryEventDef } from './score';
import type { ExperiencePlacement } from './experience/registry';

/**
 * 交際・結婚の相手（2026-12-08 のテストプレイの指摘：女性の主人公でもアオイと付き合って結婚していた）。
 * 主人公が女性のときは、相手をハルにする。交際・結婚の出来事の中だけ、アオイとハルの名前・人物・見た目を入れ替える
 * （それまでの中学・高校の思い出や、ほかの出来事の二人はそのまま）。
 */
const AOI_ID = 'school.junior-high.classmate', HARU_ID = 'town.park.friend';

/** 入れ替える出来事：卒業前の待ち合わせの約束、告白、結婚の準備、結婚生活、結婚記念日、子どもとの遊び。 */
export const PARTNER_EVENT_IDS: ReadonlySet<string> = new Set([
  'story.univ.thesis', 'story.univ.confession',
  'story.work.partner', 'story.work.partner.greeting', 'story.work.partner.plans', 'story.work.newlife',
  'story.later.partner-time', 'story.later.child-game',
]);

/** 相手として置く人の id。見た目は id から決まるので、ハルの見た目になる id に変える。 */
const PARTNER_ACTOR_IDS: Readonly<Record<string, string>> = {
  'later-partner': 'later-partner-haru',
  'work-partner-aoi': 'work-partner-haru',
  'univ-confession-aoi': 'univ-confession-haru',
};

export const partnerIsHaru = (life: Pick<LifeState, 'profile'>): boolean => life.profile.gender === 'female';

const swapText = (text: string): string => text.replace(/アオイ|ハル/g, name => name === 'アオイ' ? 'ハル' : 'アオイ');

/** 文字列（名前）と人物の id を入れ替えた写し。関数やそのほかの値は変えない。 */
function swap<T>(value: T): T {
  if (typeof value === 'string') {
    return (value === AOI_ID ? HARU_ID : value === HARU_ID ? AOI_ID : swapText(value)) as T;
  }
  if (Array.isArray(value)) return value.map(swap) as T;
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, swap(item)])) as T;
  }
  return value;
}

/** 交際・結婚の出来事を、主人公が女性のときだけハル相手の文章で読む（読み込み直した後も、その時の性別で決まる）。 */
export function bindPartnerEvents(events: readonly StoryEventDef[], life: Pick<LifeState, 'profile'>): StoryEventDef[] {
  return events.map(event => {
    if (!PARTNER_EVENT_IDS.has(event.id)) return event;
    const current = <K extends keyof StoryEventDef>(key: K): StoryEventDef[K] => partnerIsHaru(life) ? swap(event[key]) : event[key];
    return { ...event, get title() { return current('title'); }, get speaker() { return current('speaker'); },
      get intro() { return current('intro'); }, get prompt() { return current('prompt'); }, get choices() { return current('choices'); } };
  });
}

const placementCache = new WeakMap<ExperiencePlacement, ExperiencePlacement>();

/** 結婚相手として置く人を、主人公が女性ならハルにする。同じ置き方には同じ写しを返す（置き直しを繰り返さない）。 */
export function partnerPlacements(placements: readonly ExperiencePlacement[], life: Pick<LifeState, 'profile'>): ExperiencePlacement[] {
  if (!partnerIsHaru(life)) return [...placements];
  return placements.map(placement => {
    const actor = placement.interaction;
    const id = actor && PARTNER_ACTOR_IDS[actor.id];
    if (!actor || !id) return placement;
    let swapped = placementCache.get(placement);
    if (!swapped) {
      const interaction: InteractionDef = { ...actor, id, name: swapText(actor.name),
        ...(actor.sprite ? { sprite: actor.sprite.replace(/^aoi/, 'haru') } : {}),
        ...(actor.lines ? { lines: swap(actor.lines) } : {}) };
      swapped = { ...placement, interaction };
      placementCache.set(placement, swapped);
    }
    return swapped;
  });
}
