import type { PlayerAppearance } from '../core/appearance';
import type { C2D } from '../render/draw';
import { basketball, ceremony, drawing, graduation, lesson, music, office, soccer, type SceneFrame } from './art';
import { STORY_SHOT_MS, type Cutscene } from './cutscene';
export { STORY_SHOT_MS } from './cutscene';

type SceneDefinition = {
  title: string;
  captions: readonly [string, string, string];
  durations?: readonly [number, number, number];
  draw(c: C2D, frame: SceneFrame): void;
};

const SCENES = {
  'entrance-ceremony': { durations: [1600, 2300, 1400], title: '入学式', draw: ceremony, captions: [
    '新入生が着席し、校長先生が登壇した。',
    '「新入生のみなさん、入学おめでとうございます。」',
    '最後に、みんなで舞台へお辞儀をした。',
  ] },
  'junior-high-graduation': { durations: [1800, 2400, 2100], title: '中学校の卒業式', draw: (c, f) => graduation(c, f, 'junior-high'), captions: [
    '三年間を過ごした学校。卒業式が始まった。',
    '名前を呼ばれ、卒業証書を受け取った。',
    '校門の前で友達と春からの高校生活について話した。',
  ] },
  'high-school-graduation': { durations: [1800, 2400, 1500], title: '高校の卒業式', draw: (c, f) => graduation(c, f, 'high-school'), captions: [
    '高校生活を振り返りながら、卒業式を迎えた。',
    '先生から卒業証書を受け取った。',
    '友達と校門の前で記念写真を撮った。',
  ] },
  'university-graduation': { durations: [1800, 2400, 2100], title: '大学の卒業式', draw: (c, f) => graduation(c, f, 'university'), captions: [
    '大学で過ごした日々を思い出しながら式に出席した。',
    '名前を呼ばれ、学位記を受け取った。',
    '仲間と卒業を祝い、春からの生活を話し合った。',
  ] },
  'vocational-graduation': { durations: [1800, 2400, 2000], title: '専門学校の卒業式', draw: (c, f) => graduation(c, f, 'vocational'), captions: [
    '実習を重ねた日々を思い出しながら式に臨んだ。',
    '先生から卒業証書を受け取った。',
    '仲間と実習の思い出を語り合った。',
  ] },
  'class-lesson': { durations: [1600, 1900, 1700], title: '中学校の授業', draw: lesson, captions: [
    '先生が黒板に問題を書いた。',
    '考えたことをノートに書いてみる。',
    '隣の席の子と、解き方を見せ合った。',
  ] },
  'high-school-lesson': { durations: [1600, 2000, 1700], title: '高校の授業', draw: lesson, captions: [
    '先生が黒板に練習問題を書いた。',
    'まず自分で解き、考え方をノートに残した。',
    '隣の席の生徒と答えを見比べた。',
  ] },
  'university-lecture': { durations: [1600, 2000, 1700], title: '最初の講義', draw: lesson, captions: [
    '初めての講義。前のスクリーンに資料が映る。',
    '気になったことをノートに書き留めた。',
    '隣の席の学生と講義の内容を確かめ合った。',
  ] },
  'vocational-lesson': { durations: [1600, 1900, 1700], title: '最初の実習', draw: lesson, captions: [
    '実習が始まった。町の地図を前に、案内の作り方を考える。',
    '初めて来る人が迷いそうな場所を考えた。',
    '初めて読む人の立場で案内の内容を確かめた。',
  ] },
  'first-workday': { durations: [1500, 1700, 1800], title: '初出勤', draw: office, captions: [
    'オフィスに着き、待っていた先輩に挨拶した。',
    '先輩から書類を受け取った。',
    '教わった内容を先輩と一緒に確認した。',
  ] },
  soccer: { durations: [1300, 850, 1300], title: 'サッカー体験', draw: soccer, captions: [
    'ハルがゴール前に走り込んだ。',
    'ハルへパス！',
    'ハルがシュート、ゴール！',
  ] },
  basketball: { durations: [1250, 850, 1000], title: 'バスケ体験', draw: basketball, captions: [
    'ドリブルでゴールへ。',
    'ハルの合図でシュート！',
    'シュート成功！',
  ] },
  drawing: { durations: [1500, 1800, 1500], title: '美術部体験', draw: drawing, captions: [
    '美術室で、アオイとイーゼルにキャンバスを立てた。',
    '絵筆で空と草を塗り、町の木や川を描き足す。',
    '絵が完成した。並べて、同じ景色の違いを見比べた。',
  ] },
  music: { durations: [1100, 1900, 1100], title: '吹奏楽部体験', draw: music, captions: [
    '音楽室で、アオイとトランペットとクラリネットを構えた。',
    'アオイと息を合わせ、楽譜を見ながら音を重ねる。',
    '最後の音までそろった。',
  ] },
} satisfies Record<string, SceneDefinition>;

export type StoryCutsceneId = keyof typeof SCENES;

export function storyCutscene(id: StoryCutsceneId, appearance: PlayerAppearance, stage?: string): Cutscene {
  const scene: SceneDefinition = SCENES[id];
  return {
    title: scene.title,
    shotMs: STORY_SHOT_MS,
    shots: scene.captions.map((caption, shot) => ({ caption, durationMs: scene.durations?.[shot], draw: (c, progress) => scene.draw(c, { shot, progress, appearance, stage }) })),
  };
}
