import type { PendingLifeChoice } from '../../events/director';
import type { LifeState } from '../../events/life-state';
import { DEFAULT_APPEARANCE, type PlayerAppearance } from '../../core/appearance';
import { ISO_SCENE_SIZE, tripPicture } from '../../scenes/isometric-art';
import { playCutscene } from '../../scenes/cutscene';
import '../../ui/event-evidence.css';

type TripChoice = 'plan' | 'follow';
const PLAN_EVENT = 'story.hs.trip-plan';
const routes = {
  plan: { title: '地図と時刻表から考える', detail: '13時の集合から逆算して、資料館と展望公園を回る',
    stops: ['10:00 歴史資料館', '11:30 展望公園', '13:00 駅前集合'] },
  follow: { title: '班のみんなの希望をまとめる', detail: 'ハルは商店街、アオイは川沿いで写真を撮りたい',
    stops: ['10:00 商店街', '11:30 川沿いの散歩道', '13:00 駅前集合'] },
} satisfies Record<TripChoice, { title: string; detail: string; stops: string[] }>;

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => {
  const node = document.createElement(tag); node.textContent = text; node.className = className; return node;
};
function action(label: string, callback: () => void, id?: string): HTMLButtonElement {
  const button = make('button', label, 'evidence-settings'); button.type = 'button';
  if (id) button.dataset.choiceId = id;
  button.addEventListener('click', () => { if (!button.disabled) callback(); }); return button;
}
function routeCard(id: TripChoice, confirm: HTMLButtonElement): HTMLElement {
  const route = routes[id], card = make('article', '', 'evidence-trip-route');
  card.append(make('h3', route.title), make('p', route.detail));
  const stops = make('ol'); for (const stop of route.stops) stops.append(make('li', stop));
  card.append(stops, confirm); return card;
}

/** The plan belongs to the week before the trip; it grants no travel reward. */
export function renderHighSchoolTripPlan(pending: PendingLifeChoice, choose: (id: string) => void): HTMLElement {
  const view = make('section', '', 'evidence-composer evidence-trip-plan');
  view.dataset.hsExperience = 'trip-plan';
  view.append(make('h2', '班のしおりを作る'), make('p', '修学旅行まで一週間。2日目の班行動の予定を相談する。どちらの案でも、13時に駅前に集合する。'));
  const list = make('div', '', 'evidence-trip-routes'); let committed = false;
  for (const id of ['plan', 'follow'] as const) {
    if (!pending.event.choices?.some(choice => choice.id === id)) continue;
    list.append(routeCard(id, action('この予定をしおりに書く', () => {
      if (committed) return; committed = true; choose(id);
    }, id)));
  }
  view.append(list); return view;
}

/** Local actions change the outing on screen. Only the return journey commits the historical travel choice. */
export function renderHighSchoolTrip(pending: PendingLifeChoice, choose: (id: string) => void,
  appearance: PlayerAppearance = DEFAULT_APPEARANCE, life?: Pick<LifeState, 'chose'>): HTMLElement {
  const view = make('section', '', 'evidence-composer evidence-trip-plan hs-experience');
  view.dataset.hsExperience = 'trip';
  let committed = false, playing = false, phase = 0;
  const planned = (['plan', 'follow'] as const).find(id => life?.chose(PLAN_EVENT, id));
  const finish = (id: TripChoice) => {
    if (committed) return; committed = true;
    for (const button of view.querySelectorAll('button')) button.disabled = true;
    choose(id);
  };
  const scene = (id: TripChoice, step: number, heading: string, detail: string) => {
    phase = step; view.dataset.tripStage = String(step); view.replaceChildren();
    view.append(make('p', step < 3 ? '旅行2日目 · 班の自由行動' : '旅行2日目 · 宿での時間', 'hs-experience-step'), make('h2', heading));
    const canvas = make('canvas', '', 'hs-trip-picture');
    canvas.width = ISO_SCENE_SIZE.width; canvas.height = ISO_SCENE_SIZE.height;
    canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', step < 3 ? routes[id].detail : '旅館で班のみんなと過ごす');
    const context = canvas.getContext('2d'); if (context) tripPicture(context, step < 3 ? 1 : 2, id, .5, appearance);
    view.append(canvas, make('p', detail));
  };
  const feedback = (text: string, next: () => void, expected: number) => {
    if (phase !== expected) return; phase = -1;
    const result = make('div', '', 'hs-experience-feedback'); result.setAttribute('role', 'status');
    result.append(make('p', text), action('班のみんなと次へ進む', () => { if (phase === -1) next(); }));
    view.append(result);
    for (const button of view.querySelectorAll('button')) if (!result.contains(button)) button.disabled = true;
  };
  const night = (id: TripChoice) => {
    scene(id, 3, '寝る前に、班のみんなで一枚', 'ハル「みんなが起きているうちに、記念写真を撮ってもいい？」アオイも、写る人に順番に確認した。');
    view.append(action('写る人に確認して、記念写真を撮る', () => feedback(
      'みんなが了承して記念写真を撮った。写真をSNSに載せるかは、まだ話していない。そのあと消灯になり、それぞれ布団に入った。',
      () => { phase = 4; view.replaceChildren(make('h2', '旅行3日目 · 帰りの列車'),
        make('p', 'ハルやアオイとしおりを見返し、家族へのお土産を確かめた。旅行の写真は帰宅後に見せ合うことにした。'),
        action('帰りの列車に乗る', () => finish(id), id)); view.dataset.tripStage = 'return'; }, 3)));
  };
  const returnRoute = (id: TripChoice) => {
    scene(id, 2, id === 'plan' ? '12:25 · 公園から駅へ' : '12:30 · 川沿いから駅へ',
      id === 'plan' ? '集合は13:00。案内板には「駅まで川沿い25分／見晴らしの道40分」。どちらを歩こう？'
        : '集合は13:00。駅へは20分。アオイ「もう少し先でも写真を撮りたいけど、折り返す時間かな？」');
    const direct = id === 'plan' ? '川沿い25分の道で駅へ向かう' : 'ここで一枚撮って、駅へ向かう';
    const detour = id === 'plan' ? '見晴らしの道も気になる' : 'あと20分、川沿いを進む案を確かめる';
    view.append(action(direct, () => feedback('12:50、班のみんなで駅に着いた。ハル「集合の10分前に着けたね。最後に人数も確かめよう。」', () => night(id), 2)),
      action(detour, () => {
        if (phase !== 2) return;
        const note = view.querySelector('.hs-trip-route-warning') ?? make('p', '', 'hs-trip-route-warning');
        note.setAttribute('role', 'status'); note.textContent = id === 'plan'
          ? 'この道だと13:05に到着してしまう。アオイと地図を確かめ、集合に間に合う道を選び直そう。'
          : '20分進んでから駅へ向かうと13時を過ぎる。ハル「続きは次の旅行で見よう。今は集合を優先しようか。」';
        if (!view.contains(note)) view.append(note);
      }));
  };
  const outing = (id: TripChoice) => {
    scene(id, 1, id === 'plan' ? '10:00 · 歴史資料館' : '10:00 · 商店街',
      id === 'plan' ? '入口には昔の町並みと鉄道の展示。アオイは町の写真、ハルは古い列車が気になっている。'
        : 'ハルはお菓子屋、アオイは通りの写真を見たいと言う。次の川沿いへは11:30までに出発したい。');
    const choices = id === 'plan'
      ? [['写真を見てから、鉄道の展示へ', '昔の写真を今の町と見比べ、ハルに古い列車の話も聞いた。予定より長く話し込んだので、公園では時計を確かめることにした。'],
        ['一人ずつ見たい展示を案内してもらう', 'アオイとハルに順番に説明してもらった。しおりに一人ずつお気に入りを書き、公園へ向かった。']]
      : [['お菓子屋から一緒に歩き、撮影場所を探す', 'ハルと選んだお菓子を休憩で分けた。アオイが気づいた路地も一緒に見て、次は川沿いへ向かった。'],
        ['通りの写真を撮り、帰り道でお菓子屋に寄る', 'アオイが撮りたい構図を一緒に探した。帰り道でハルのお菓子も選び、予定どおり川沿いへ向かった。']];
    for (const [label, result] of choices) view.append(action(label, () => feedback(result, () => returnRoute(id), 1)));
  };
  const depart = (id: TripChoice) => {
    if (playing || committed) return; playing = true;
    playCutscene(view, { title: '修学旅行の朝', shotMs: 1600, size: ISO_SCENE_SIZE,
      shots: [{ caption: '一週間後。しおりと集合時刻を確かめ、ハル、アオイと列車に乗った。',
        draw: (context, progress) => tripPicture(context, 0, id, progress, appearance) }] },
    () => { if (phase === 0) outing(id); }, { skipLabel: '出発の場面をスキップ' });
  };
  view.append(make('h2', '駅で班のしおりを確認'), make('p', planned
    ? '教室で決めた予定を持ってきた。今日はこの班で、2泊3日の旅行へ出発する。'
    : '班で回る場所を確認しよう。2日目は13時に駅前に集合する。'));
  const list = make('div', '', 'evidence-trip-routes');
  for (const id of planned ? [planned] : ['plan', 'follow'] as const) {
    if (!pending.event.choices?.some(choice => choice.id === id)) continue;
    list.append(routeCard(id, action('班のみんなと出発する', () => depart(id), id)));
  }
  view.append(list); return view;
}
