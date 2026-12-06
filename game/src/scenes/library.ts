import type { PlayerAppearance } from '../core/appearance';
import type { C2D } from '../render/draw';
import { basketball, ceremony, drawing, graduation, lesson, music, office, soccer, type SceneFrame } from './art';
import type { Cutscene } from './cutscene';

// Playback timing is a playtest proposal. Each new scene has three shots.
export const STORY_SHOT_MS = 1200;
export const GRADUATION_SHOT_MS = 4000;

type SceneDefinition = {
  title: string;
  shotMs?: number;
  captions: readonly [string, string, string];
  draw(c: C2D, frame: SceneFrame): void;
};

const SCENES = {
  'entrance-ceremony': { title: '入学式', draw: ceremony, captions: [
    '新入生が着席し、校長先生が登壇した。',
    '「新入生のみなさん、入学おめでとうございます。」',
    '最後に、みんなで舞台へお辞儀をした。',
  ] },
  'junior-high-graduation': { shotMs: GRADUATION_SHOT_MS, title: '中学校の卒業式', draw: (c, f) => graduation(c, f, 'junior-high'), captions: [
    '三年間を過ごした学校。卒業式が始まった。',
    '名前を呼ばれ、卒業証書を受け取った。',
    '校門の前で友達と最後の挨拶を交わした。',
  ] },
  'high-school-graduation': { shotMs: GRADUATION_SHOT_MS, title: '高校の卒業式', draw: (c, f) => graduation(c, f, 'high-school'), captions: [
    '高校生活を振り返りながら、卒業式に出席した。',
    '先生から卒業証書を受け取った。',
    '友達と校門の前で記念写真を撮った。',
  ] },
  'university-graduation': { shotMs: GRADUATION_SHOT_MS, title: '大学の卒業式', draw: (c, f) => graduation(c, f, 'university'), captions: [
    '大学で過ごした日々を振り返る学位記授与式。',
    '学位記を受け取り、先生にお礼を伝えた。',
    '仲間と新しい生活への一歩を踏み出した。',
  ] },
  'vocational-graduation': { shotMs: GRADUATION_SHOT_MS, title: '専門学校の卒業式', draw: (c, f) => graduation(c, f, 'vocational'), captions: [
    '実習を重ねた日々を思い出しながら式に臨んだ。',
    '先生から卒業証書を受け取った。',
    '仲間と互いのこれからの仕事を応援した。',
  ] },
  'class-lesson': { title: '中学校の授業', draw: lesson, captions: [
    '先生が黒板に問題を書いた。',
    '考えたことをノートに書いてみる。',
    '隣の席の子と、解き方を見せ合った。',
  ] },
  'high-school-lesson': { title: '高校の授業', draw: lesson, captions: [
    '授業で、先生が試験に向けた練習問題を書いた。',
    'まず自分で解き、途中の考え方もノートに残す。',
    '隣の席と答えを比べて、自分が見落とした箇所に印をつけた。',
  ] },
  'university-lecture': { title: '最初の講義', draw: lesson, captions: [
    '初めての講義。前のスクリーンに資料が映る。',
    '気になったことを、ノートに一行ずつ書く。',
    '講義が終わり、隣の席のノートものぞいた。',
  ] },
  'vocational-lesson': { title: '最初の実習', draw: lesson, captions: [
    '実習が始まった。町の地図を前に、案内の作り方を考える。',
    '初めて通る人が迷いそうな場所に印をつける。',
    '書き込んだ地図を、隣の席のアオイに見せた。',
  ] },
  'first-workday': { title: '初出勤', draw: office, captions: [
    'オフィスに着き、待っていた先輩に挨拶した。',
    '先輩から書類を受け取る。',
    '引き継ぐ内容が分かるよう、書類を一緒に確かめた。',
  ] },
  soccer: { title: 'サッカー体験', draw: soccer, captions: [
    'グラウンドで、ハルがゴール前へ走り込む。',
    '走る先をねらってパスを出した。',
    'ハルが受け取ってゴール！ 二人でシュートを決めた。',
  ] },
  basketball: { title: 'バスケ体験', draw: basketball, captions: [
    '体育館で、ハルとシュート練習。ドリブルで近づく。',
    'ハルの合図で、リングめがけてシュート。',
    'ボールがネットを通った。今度はハルの番だ。',
  ] },
  drawing: { title: '美術部体験', draw: drawing, captions: [
    '美術室で、アオイとイーゼルにキャンバスを立てた。',
    '絵筆で空と草を塗り、町の木や川を描き足す。',
    '絵が完成した。並べて、同じ景色の違いを見比べた。',
  ] },
  music: { title: '吹奏楽部体験', draw: music, captions: [
    '音楽室で、アオイとトランペットとクラリネットを構えた。',
    'アオイと息を合わせ、楽譜を見ながら音を重ねる。',
    '最後まで音がそろった。二人で一曲を演奏した。',
  ] },
} satisfies Record<string, SceneDefinition>;

export type StoryCutsceneId = keyof typeof SCENES;

export function storyCutscene(id: StoryCutsceneId, appearance: PlayerAppearance, stage?: string): Cutscene {
  const scene = SCENES[id];
  return {
    title: scene.title,
    shotMs: 'shotMs' in scene ? scene.shotMs : STORY_SHOT_MS,
    shots: scene.captions.map((caption, shot) => ({ caption, draw: (c, progress) => scene.draw(c, { shot, progress, appearance, stage }) })),
  };
}
