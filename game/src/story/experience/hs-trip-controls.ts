import type { PendingLifeChoice } from '../../events/director';
import { DEFAULT_APPEARANCE, type PlayerAppearance } from '../../core/appearance';
import { ISO_SCENE_SIZE, tripPicture } from '../../scenes/isometric-art';
import { playCutscene } from '../../scenes/cutscene';
import '../../ui/event-evidence.css';

type TripChoice = 'plan' | 'follow';
const routes = {
  plan: { title: '地図と時刻表から考える', detail: '帰りの集合から逆算して回る',
    stops: ['10:00 歴史資料館', '11:30 展望公園', '13:00 駅前集合'] },
  follow: { title: '班のみんなの希望をまとめる', detail: 'ハルは商店街、もう一人は川沿いを希望',
    stops: ['10:00 商店街', '11:30 川沿いの散歩道', '13:00 駅前集合'] },
} satisfies Record<TripChoice, { title: string; detail: string; stops: string[] }>;

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
};

/** Planning choices keep the existing IDs and scores. The short trip playback has no reward until it ends/skips. */
export function renderHighSchoolTrip(pending: PendingLifeChoice, choose: (id: string) => void, appearance: PlayerAppearance = DEFAULT_APPEARANCE): HTMLElement {
  const view = make('section', '', 'evidence-composer evidence-trip-plan');
  view.append(make('h2', '修学旅行のしおり'), make('p', '班で回る場所を決めよう。13時には駅に集合する。'));
  const list = make('div', '', 'evidence-trip-routes');
  const play = (choice: TripChoice) => {
    if (view.dataset.playing) return;
    view.dataset.playing = 'true';
    const labels = ['朝：班のみんなで列車に乗って出発した。',
      choice === 'plan' ? '昼：資料館と公園を回り、予定どおり集合した。' : '昼：商店街でお菓子を分け、川沿いをみんなで歩いた。',
      '夜：旅館で一休み。撮っていいか聞かれ、記念写真を撮ってもらった。'];
    playCutscene(view, {
      title: '修学旅行', shotMs: 2200, size: ISO_SCENE_SIZE,
      shots: labels.map((caption, shot) => ({ caption, draw: (c, progress) => tripPicture(c, shot, choice, progress, appearance) })),
    }, () => choose(choice), {
      choiceId: choice, skipLabel: '旅行の場面をスキップ', onShot: shot => { view.dataset.tripScene = String(shot); },
    });
  };
  for (const id of ['plan', 'follow'] as const) {
    const choice = pending.event.choices?.find(item => item.id === id);
    if (!choice) continue;
    const route = routes[id];
    const card = make('article', '', 'evidence-trip-route');
    card.append(make('h3', route.title), make('p', route.detail));
    const stops = make('ol');
    for (const stop of route.stops) stops.append(make('li', stop));
    const confirm = make('button', id === 'plan' ? 'この順路で出発' : 'みんなの希望で出発', 'evidence-settings');
    confirm.type = 'button';
    confirm.dataset.choiceId = id;
    confirm.addEventListener('click', () => play(id));
    card.append(stops, confirm);
    list.append(card);
  }
  view.append(list);
  return view;
}
