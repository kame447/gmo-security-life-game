import type { PendingLifeChoice } from '../../events/director';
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

/** A compact in-game postcard sequence, drawn at pixel scale with no external resources. */
function tripPicture(canvas: HTMLCanvasElement, scene: number, choice: TripChoice): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = color; c.fillRect(x, y, w, h);
  };
  rect('#a9d8ec', 0, 0, 160, 90);
  if (scene === 0) {
    rect('#80b26e', 0, 48, 160, 42);
    rect('#69965d', 0, 64, 160, 26);
    rect('#59616c', 0, 72, 160, 18);
    for (let x = 0; x < 160; x += 13) rect('#ad8a68', x, 79, 8, 4);
    rect('#c9d5d8', 0, 70, 160, 2); rect('#c9d5d8', 0, 84, 160, 2);
    rect('#f5eee0', 15, 32, 132, 38); rect('#457287', 15, 32, 132, 5);
    rect('#457287', 15, 59, 132, 5);
    for (let x = 22; x < 138; x += 23) {
      rect('#334454', x, 40, 18, 15); rect('#a5d9ec', x + 2, 42, 14, 11);
    }
    rect('#303a42', 28, 69, 12, 5); rect('#303a42', 120, 69, 12, 5);
  } else if (scene === 1) {
    rect('#7bad6a', 0, 50, 160, 40);
    rect('#e3cfaa', 0, 68, 160, 22);
    for (let x = 8; x < 142; x += 44) {
      rect('#e7dac1', x, 30, 36, 36); rect('#8b614d', x - 3, 25, 42, 6);
      rect('#7897a5', x + 6, 38, 8, 11); rect('#7897a5', x + 21, 38, 8, 11);
      rect('#665348', x + 15, 51, 8, 15);
      if (choice === 'follow') { rect('#c06858', x, 48, 36, 5); rect('#f1d28b', x, 53, 36, 3); }
    }
  } else {
    rect('#49536b', 0, 0, 160, 90);
    rect('#ba926c', 0, 57, 160, 33);
    for (let x = 0; x < 160; x += 32) rect('#8d6e53', x, 57, 1, 33);
    rect('#d9d0be', 12, 13, 39, 36); rect('#657f9d', 15, 16, 33, 30);
    rect('#f5dfac', 36, 21, 5, 5);
    rect('#ebdfce', 105, 60, 44, 24); rect('#9bb0c6', 105, 69, 44, 15);
  }
  if (scene !== 0) {
    for (const [x, color] of [[55, '#507c97'], [76, '#9a7562'], [97, '#686c9e']] as const) {
      rect('#eec8a3', x, 51, 9, 10); rect('#413733', x - 1, 48, 11, 5);
      rect(color, x - 2, 61, 13, 13); rect('#394957', x, 74, 3, 6); rect('#394957', x + 6, 74, 3, 6);
    }
  }
}

/** Planning choices keep the existing IDs and scores. The short trip playback has no reward until it ends/skips. */
export function renderHighSchoolTrip(pending: PendingLifeChoice, choose: (id: string) => void): HTMLElement {
  const view = make('section', '', 'evidence-composer evidence-trip-plan');
  view.append(make('h2', '修学旅行のしおり'), make('p', '班で回る場所を決めよう。13時には駅に集合する。'));
  const list = make('div', '', 'evidence-trip-routes');
  const play = (choice: TripChoice) => {
    if (view.dataset.playing) return;
    view.dataset.playing = 'true';
    const title = make('h2', '修学旅行');
    const canvas = make('canvas', '', 'evidence-trip-scene');
    canvas.width = 160; canvas.height = 90;
    canvas.setAttribute('role', 'img');
    const caption = make('p', '', 'evidence-trip-caption');
    caption.setAttribute('aria-live', 'polite');
    const skip = make('button', '旅行の場面をスキップ', 'evidence-settings');
    skip.type = 'button';
    skip.dataset.choiceId = choice;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (view.isConnected) choose(choice);
    };
    const labels = ['朝：班のみんなで列車に乗って出発した。',
      choice === 'plan' ? '昼：資料館と公園を回り、予定どおり集合した。' : '昼：商店街でお菓子を分け、川沿いをみんなで歩いた。',
      '夜：旅館で一休み。撮っていいか聞かれ、記念写真を撮ってもらった。'];
    function show(scene: number) {
      if (!view.isConnected || finished) return;
      if (scene >= labels.length) { finish(); return; }
      tripPicture(canvas, scene, choice);
      canvas.setAttribute('aria-label', labels[scene]);
      caption.textContent = labels[scene];
      view.dataset.tripScene = String(scene);
      timer = setTimeout(() => show(scene + 1), 2200);
    }
    skip.addEventListener('click', finish);
    view.replaceChildren(title, canvas, caption, skip);
    skip.focus({ preventScroll: true });
    show(0);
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
