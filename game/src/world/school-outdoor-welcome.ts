import type { InteractionDef, ObjectDef } from '../core/types';
import { toRuntime, type AreaRuntime, type World } from './runtime';

type School = 'school' | 'high-school';
export type SchoolOutdoorWelcomeDays = Readonly<Record<School, boolean>>;

/** The first commute starts before the classmate's meeting, including resumed saves. */
export function schoolOutdoorWelcomeDays(position: { stageId: string; stepId?: string; awaitingClubDay?: boolean }): SchoolOutdoorWelcomeDays {
  return {
    school: position.stageId === 'junior-high' && (position.stepId === 'story.jh.entrance' || position.awaitingClubDay === true),
    'high-school': position.stageId === 'high-school' && (position.stepId === 'story.hs.entrance' ||
      /^story\.hs\.arrival\.[^.]+\.(meet|classroom)$/.test(position.stepId ?? '')),
  };
}

const prefixFor = (school: School) => `${school}-outdoor-welcome-`;

/** Gate and front-door scenes are both visible even when someone crosses the school field. */
export function schoolOutdoorWelcome(school: School): { objects: ObjectDef[]; interactions: InteractionDef[] } {
  const high = school === 'high-school', prefix = prefixFor(school);
  const objects: ObjectDef[] = [], interactions: InteractionDef[] = [];
  const prop = (name: string, kind: string, x: number, y: number, w = 1, solid = true) => {
    objects.push({ id: prefix + name, kind: `school-outdoor-${kind}`, x, y, w, h: 1,
      style: high ? 'high-school' : 'junior-high', solid, layer: 'sorted' });
  };
  const signs = high ? [[22, 28], [16, 13]] : [[106, 36], [106, 21]];
  signs.forEach(([x, y], index) => {
    prop(`sign-${index}`, 'sign', x, y, 2);
    interactions.push({ id: `${prefix}sign-inspect-${index}`, kind: 'sign', name: '入学式の立て看板', x, y, w: 2,
      solid: false, eventKey: `${prefix}sign-${index}`,
      lines: [`${high ? 'みなと高校' : '中学校'}へようこそ。入学おめでとうございます。`,
        '新入生は校舎の玄関でクラスを確認し、自分の教室へお進みください。入学式へは担任の先生と一緒に向かいます。'] });
  });
  const flowers = high ? [[14, 28], [19, 28], [11, 12], [19, 13]] : [[96, 36], [109, 36], [100, 20], [109, 21]];
  flowers.forEach(([x, y], index) => prop(`flowers-${index}`, 'flowers', x, y));
  const cloth = high ? [[3, 27, 10], [19, 27, 12], [5, 12, 6], [18, 12, 5]]
    : [[91, 35, 7], [105, 35, 8], [94, 20, 6], [106, 20, 8]];
  cloth.forEach(([x, y, w], index) => prop(`bunting-${index}`, 'bunting', x, y, w, false));

  const positions = high ? [[14, 29], [20, 29], [6, 25], [5, 17], [7, 14], [22, 14]]
    : [[99, 36], [97, 33], [98, 32], [94, 25], [99, 22], [111, 22]];
  const students = high ? ['hs-student', 'hs-student-girl'] : ['school-student-short', 'school-student-bob', 'school-student-tied'];
  const people = [
    { name: '新入生', sprite: students[0], lines: ['入学式の看板が出てる！ 新しい学校に来たんだって、実感がわいてきたよ。'] },
    { name: '保護者', sprite: 'father', lines: ['花の前で記念写真を撮ったら、校舎の玄関へ行こうか。通る人の邪魔にならないようにね。'] },
    { name: '新入生', sprite: students[1], lines: ['式の前に、まず自分の教室へ行くんだって。玄関のクラス案内を見てこよう。'] },
    { name: '案内の先生', sprite: high ? 'hs-teacher' : 'teacher', lines: ['入学おめでとうございます。校舎の正面が玄関です。', '上履きに替え、クラス案内を確認してください。体育館へは教室からみんなで向かいます。'] },
    { name: '新入生', sprite: students[students.length - 1], lines: ['上履きも、入学の案内も持ってきたよ。少し緊張するけど、楽しみだな。'] },
    { name: '保護者', sprite: 'mother', lines: ['校舎の前にもお花があるのね。今日はいい入学式になりそう。'] },
  ];
  positions.forEach(([x, y], index) => interactions.push({ ...people[index],
    id: `${prefix}person-${index}`, kind: 'npc', x, y, facing: index % 2 ? 'left' : 'right', solid: true,
    eventKey: `${prefix}person-${index}` }));
  return { objects, interactions };
}

function free(area: AreaRuntime, rect: { x: number; y: number; w?: number; h?: number }): boolean {
  for (let y = rect.y; y < rect.y + (rect.h ?? 1); y++) for (let x = rect.x; x < rect.x + (rect.w ?? 1); x++) {
    if (x < 0 || y < 0 || x >= area.width || y >= area.height || area.solid[y * area.width + x] ||
      area.portalAt.has(y * area.width + x)) return false;
  }
  return true;
}

/** Replace only our tagged additions; town edits and other temporary story actors survive. */
export function syncSchoolOutdoorWelcome(world: Pick<World, 'areas'>, days: SchoolOutdoorWelcomeDays): void {
  for (const [school, areaId] of [['school', 'town-main'], ['high-school', 'town-neighbor']] as const) {
    const area = world.areas.get(areaId);
    if (!area || area.def.kind !== 'outdoor') continue;
    const prefix = prefixFor(school), ours = (id?: string) => id?.startsWith(prefix) === true;
    const active = area.objects.some(object => ours(object.id));
    if (active === days[school]) continue;
    const objects = area.objects.filter(object => !ours(object.id));
    const interactions = area.interactions.filter(actor => !ours(actor.id));
    if (days[school]) {
      const additions = schoolOutdoorWelcome(school);
      // Edited maps may have moved furniture into the decorative border. Keep those edits usable.
      const accepted = additions.objects.filter(object => !object.solid || free(area, object));
      objects.push(...accepted);
      interactions.push(...additions.interactions.filter(actor => actor.kind === 'npc' ? free(area, actor)
        : accepted.some(object => object.kind === 'school-outdoor-sign' && object.x === actor.x && object.y === actor.y)));
    }
    world.areas.set(areaId, toRuntime({ ...area.def, objects, interactions }));
  }
}
