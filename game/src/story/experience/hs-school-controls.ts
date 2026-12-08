import type { PendingLifeChoice } from '../../events/director';
import type { LifeState } from '../../events/life-state';
import type { LifeChoiceDef } from '../../events/life-events';
import { renderHighSchoolSports } from './hs-sports-controls';
import { HS_FESTIVAL_MATERIALS_ID, HS_PART_TIME_ID, HS_PART_TIME_CHOICES, highSchoolFestivalPlan } from './hs-daily';
import { HS_CURRENT_SCHOOL_CHOICES, HS_SCHOOL_LIFE, HS_SELECTABLE_ACTIVITY_IDS } from './hs-school-life';

type SchoolState = Pick<LifeState, 'ability' | 'chose'>;
type Finish = (choiceId: string, label?: string) => HTMLButtonElement;
type TaskOption = { id: string; label: string; result: string };

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '') => {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
};
const action = (id: string, label: string, click: () => void) => {
  const button = make('button', label);
  button.type = 'button';
  button.className = 'evidence-settings';
  button.dataset.schoolAction = id;
  button.addEventListener('click', click);
  return button;
};

function table(headings: string[], rows: readonly (readonly string[])[]): HTMLTableElement {
  const element = make('table');
  element.className = 'hs-school-table';
  element.style.width = '100%';
  element.style.borderCollapse = 'collapse';
  const header = make('tr');
  for (const heading of headings) { const cell = make('th', heading); cell.scope = 'col'; header.append(cell); }
  const head = make('thead'); head.append(header);
  const body = make('tbody');
  for (const row of rows) {
    const line = make('tr');
    for (const text of row) { const cell = make('td', text); cell.style.padding = '5px 4px'; line.append(cell); }
    body.append(line);
  }
  element.append(head, body);
  return element;
}

function show(view: HTMLElement, step: string, title: string, text: string, ...content: HTMLElement[]): void {
  view.dataset.hsSchoolStep = step;
  const heading = make('h2', title); heading.tabIndex = -1;
  view.replaceChildren(heading, make('p', text), ...content);
  view.scrollTop = 0;
  heading.focus({ preventScroll: true });
}

const lessonTable = () => table(['販売案', 'A案', 'B案'], [
  ['1個の売値', '100円', '150円'], ['売れると予想した数', '30個', '24個'],
  ['売上の予想', '3,000円', '3,600円'], ['材料費（1個60円）', '1,800円', '1,440円'],
]);

function profitChart(): HTMLElement {
  const chart = make('div'); chart.setAttribute('aria-label', '予想どおり売れた場合、材料費を引いた金額。A案1200円、B案2160円');
  for (const [name, amount] of [['A案', 1_200], ['B案', 2_160]] as const) {
    const row = make('div', `${name} ${amount.toLocaleString('ja-JP')}円`);
    const bar = make('div'); bar.style.width = `${amount / 2_160 * 100}%`; bar.style.height = '12px'; bar.style.background = '#477e78';
    row.append(bar); chart.append(row);
  }
  return chart;
}

function renderLesson(view: HTMLElement, choices: readonly LifeChoiceDef[], finish: Finish): void {
  const modes = choices.filter(choice => ['solve', 'discuss', 'diagram'].includes(choice.id));
  const board = make('ul'); board.setAttribute('aria-label', '黒板のまとめ');
  for (const text of ['売上＝1個の売値×売れた個数', '手元に残る金額＝売上−材料費', '売れる個数は予想（「予想どおりなら」と条件をつける）']) board.append(make('li', text));
  show(view, 'lesson-method', '練習問題：模擬店の二つの案', 'プリントの問題「同じ商品を売る二つの案がある。予想どおり売れたとき、手元に多く残るのはどちらで、いくら多い？」 黒板のまとめを使って解いてみよう。', board, lessonTable());
  for (const choice of modes) view.append(action(`lesson-${choice.id}`, choice.label, () => {
    const status = make('p'); status.setAttribute('role', 'status');
    const options = choice.id === 'solve'
      ? [['sales', 'B案が600円多い'], ['profit', 'B案が960円多い'], ['a', 'A案が600円多い']]
      : choice.id === 'discuss'
        ? [['price', 'B案は値段が高いから、必ず多く残る'], ['condition', '予想どおり売れるならB案が多く残る。予想と売れ残りも確かめたい']]
        : [['sales', '売上3,000円と3,600円の棒を「残る金額」として示す'], ['profit', '材料費を引いた1,200円と2,160円の棒を示す']];
    const correct = choice.id === 'discuss' ? 'condition' : 'profit';
    show(view, 'lesson-work', choice.id === 'solve' ? '材料費を引くと、どちらがいくら多い？'
      : choice.id === 'discuss' ? '隣の人の説明を確かめる' : '材料費を引いた金額を棒で比べる',
    choice.id === 'discuss' ? '隣の人は「高く売るB案にすれば、必ずうまくいく」と話している。表の前提も含めると、どう説明する？'
      : '差引の金額は、売上から材料費を引いたもの。売上と手元に残る金額を分けて考えよう。', lessonTable(), status);
    for (const [id, label] of options) view.append(action(`lesson-answer-${id}`, label, () => {
      if (id !== correct) { status.textContent = choice.id === 'discuss'
        ? '30個・24個は売れる数の予想。高くすれば同じだけ売れるとは限らない。余る材料の費用も確かめよう。'
        : 'A案は3,000−1,800＝1,200円、B案は3,600−1,440＝2,160円。売上の差600円とは違う。'; return; }
      const chart = choice.id === 'diagram' ? profitChart()
        : table(['材料費を引いた金額', '予想どおり売れた場合'], [['A案', '1,200円'], ['B案', '2,160円'], ['差', 'B案が960円多い']]);
      show(view, 'lesson-result', '答え合わせと授業のまとめ', '先生「この予想どおりなら、B案の方が960円多く残ります。ただし売れる個数は予想で、材料以外の費用もこの表にはありません。実際に計画するときは、売れ残りや必要な費用も調べましょう」', chart,
        make('p', 'チャイムが鳴った。先生「次の時間は、予想した個数をどうやって確かめるかを考えます」'),
        finish(choice.id, '理由と条件をノートにまとめ、授業を終える'));
    }));
  }));
}

const activities = {
  badminton: { title: 'バドミントン部', place: '体育館', work: '返球とペアの動き', question: 'ペアが前に出ている。自分はどこを守る？',
    options: [{ id: 'back', label: '後ろを守り、声をかける', result: '前と後ろを分担できた。相手の位置を見て動く練習を続ける部活だ。' },
      { id: 'front', label: '自分も前に出てみる', result: '二人とも前に寄ると、後ろが空いた。部の先輩から、位置を補い合うコツを聞いた。' }] },
  'table-tennis': { title: '卓球部', place: '体育館', work: 'コースを選んで返球', question: '相手が台の左側へ寄っている。どこを狙う？',
    options: [{ id: 'open', label: '空いている右側へ返す', result: '相手を動かすコースに返せた。小さなラケットの角度を調整する練習がある。' },
      { id: 'rally', label: '中央へ返してラリーを続ける', result: '速さを抑えて返すとラリーが続いた。安定した返球から練習できる。' }] },
  photography: { title: '写真部', place: '部活動室・町', work: '写真の構図と展示', question: '公園の木を主役にしたい。どちらの切り取り方にする？',
    options: [{ id: 'close', label: '木を大きく写す', result: '枝や葉の形に目が向く写真になった。何を見せたいかで構図を決める。' },
      { id: 'wide', label: '道も含めて広く写す', result: '木のある場所や、そこへ続く道が伝わった。同じ景色でも見せ方を選べる。' }] },
  'light-music': { title: '軽音楽部', place: '音楽室', work: '仲間とリズム・音量合わせ', question: '歌よりギターが大きく聞こえる。どう調整する？',
    options: [{ id: 'lower', label: 'ギターを少し下げる', result: '歌と楽器の両方が聞き取りやすくなった。仲間の音を聞きながら合わせる。' },
      { id: 'raise', label: '歌を少し上げる', result: '歌は聞こえたが全体も大きくなった。部員から、ほかの音を下げる方法も教わった。' }] },
  'part-time': { title: 'アルバイト', place: '隣町のコンビニ', work: '商品とレジを確かめる', question: '売場とレジで値段が違う。初日はどう進める？',
    options: [{ id: 'ask', label: '店長と商品番号を照合する', result: '一人で金額を変えず、同じ商品か確認してから相談する。初回シフトでは実際にレジを練習する。' },
      { id: 'memo', label: '違う金額をメモして相談する', result: '商品の名前・番号・金額を残すと相談しやすい。学校や家族とも、働く時間を確かめて始める。' }] },
  free: { title: '自由時間', place: '図書室・町・自宅', work: '日ごとに予定を選ぶ', question: '今日の放課後、何をしてみたい？',
    options: [{ id: 'read', label: '気になったことを図書室で調べる', result: '授業で生まれた疑問を、放課後に調べられる。翌日は別の予定にしてもよい。' },
      { id: 'walk', label: '友達と帰り道で話す', result: '決まった所属を作らず、友達や自分の時間を大切にできる。' }] },
} satisfies Record<string, { title: string; place: string; work: string; question: string; options: TaskOption[] }>;

function activityPicture(activity: string, detail = false): HTMLCanvasElement {
  const canvas = make('canvas'); canvas.width = 360; canvas.height = 130;
  canvas.style.width = '100%'; canvas.style.height = 'auto'; canvas.style.maxHeight = '150px';
  canvas.setAttribute('aria-label', activity === 'photography' ? '公園の木と道の構図見本' : '練習する場所の見取り図');
  const c = canvas.getContext?.('2d');
  if (!c) return canvas;
  c.fillStyle = '#d9e7db'; c.fillRect(0, 0, 360, 130);
  if (activity === 'photography') {
    c.fillStyle = '#a6d6e3'; c.fillRect(0, 0, 360, 80);
    c.fillStyle = '#d6bb88'; c.beginPath(); c.moveTo(200, 130); c.lineTo(260, 130); c.lineTo(180, 62); c.lineTo(160, 62); c.fill();
    const x = detail ? 170 : 90, size = detail ? 42 : 28;
    c.fillStyle = '#715333'; c.fillRect(x - 4, 65, 8, 50);
    c.fillStyle = '#477e4e'; c.beginPath(); c.arc(x, 48, size, 0, Math.PI * 2); c.fill();
  } else {
    c.fillStyle = '#4a8378'; c.fillRect(30, 15, 300, 100);
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.strokeRect(35, 20, 290, 90);
    c.beginPath(); c.moveTo(180, 20); c.lineTo(180, 110); c.stroke();
    const people: readonly [number, number, string, string][] = activity === 'badminton'
      ? [[85, 48, '#e0ae45', '相手'], [220, 42, '#a3c8e4', 'ペア'], [290, detail ? 85 : 75, '#efb4b7', '自分']]
      : [[80, 45, '#e0ae45', '相手'], [250, detail ? 85 : 65, '#efb4b7', '自分']];
    for (const [x, y, color, label] of people) {
      c.fillStyle = color; c.beginPath(); c.arc(x, y, 10, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff'; c.font = '13px sans-serif'; c.fillText(label, x - 13, y + 23);
    }
  }
  return canvas;
}

function photoComparison(): HTMLElement {
  const comparison = make('div'); comparison.dataset.schoolPhotoComparison = 'true';
  comparison.style.display = 'grid'; comparison.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))'; comparison.style.gap = '8px';
  for (const [detail, caption] of [[true, '木の光や形を大きく'], [false, '道と場所の広がりも']] as const) {
    const figure = make('figure'); figure.style.margin = '0';
    figure.append(activityPicture('photography', detail), make('figcaption', caption)); comparison.append(figure);
  }
  return comparison;
}

function activityVisual(activityId: string): HTMLElement {
  return activityId === 'photography' ? photoComparison()
    : activityId === 'light-music' ? bandLevels() : activityPicture(activityId);
}

function changedVisual(activityId: string, actionId: string): HTMLElement[] {
  if (activityId === 'photography') return [activityPicture('photography', actionId === 'close' || actionId === 'detail')];
  if (activityId === 'light-music') return [bandLevels(actionId === 'lower' ? 4 : 8, actionId === 'raise' ? 8 : 4)];
  return [];
}

function renderActivities(view: HTMLElement, choices: readonly LifeChoiceDef[], finish: Finish): void {
  const menu = () => {
    show(view, 'activity-list', '高校の活動紹介', '場所と取り組むことを比べ、紹介コーナーで一つ試してから決めよう。別の候補も見直せる。');
    for (const id of HS_SELECTABLE_ACTIVITY_IDS) {
      if (!choices.some(choice => choice.id === id)) continue;
      const item = activities[id];
      view.append(action(`activity-preview-${id}`, `${item.title}｜${item.place}｜${item.work}`, () => {
        const content: HTMLElement[] = [];
        if (['badminton', 'table-tennis', 'photography', 'light-music'].includes(id)) content.push(activityVisual(id));
        show(view, 'activity-trial', `${item.title}の紹介を試す`, item.question, ...content);
        for (const option of item.options) view.append(action(`activity-try-${option.id}`, option.label, () => {
          show(view, 'activity-decision', `${item.title}を試してみた`, option.result, ...changedVisual(id, option.id),
            action('activity-back', 'ほかの活動も見る', menu), finish(id, `${item.title}に決める`));
        }));
        view.append(action('activity-back', '活動一覧に戻る', menu));
      }));
    }
  };
  menu();
}

export function highSchoolClubResponse(eventId: string, preparation: string, actionId: string,
  life: Pick<LifeState, 'ability'>): string {
  if (eventId === HS_SCHOOL_LIFE.badminton) {
    if (actionId === 'cover') return preparation === 'prepare-practice' || life.ability('fitness') >= 3
      ? '練習した声かけと足運びを使い、ペアと守る場所を分担できた。苦しい返球もつなぎ、一本を取り返した。'
      : '深く返して態勢を整えた。次の速い返球には届かなかったが、ペアと守る場所を確認できた。';
    return life.ability('fitness') >= 4 ? '素早く踏み込んで攻めた。返球のあとも戻れたが、ペアとの声かけは次の課題になった。'
      : '急いで強く打つと、返球がネットにかかった。次の一本はペアと声をかけて立て直した。';
  }
  if (eventId === HS_SCHOOL_LIFE.tableTennis) return actionId === 'open'
    ? preparation === 'prepare-practice' || life.ability('fitness') >= 3
      ? '練習したラケットの角度で、空いたコースへ返せた。相手を動かし、ラリーを有利に進められた。'
      : '空いたコースを狙ったが、少し台を外れた。部員に教わった角度を思い出し、次は力を抑えた。'
    : '速さを落として中央へ返すと、ラリーが続いた。相手の動きを見る時間を作れた。';
  if (eventId === HS_SCHOOL_LIFE.photography) return actionId === 'detail'
    ? preparation === 'prepare-select' || life.ability('creativity') >= 3
      ? '光の当たる葉と道の奥行きに、来場者が気づいてくれた。準備で選んだ構図が、見せたい部分を伝えた。'
      : '木はよく見えたが、どの場所かは伝わりにくかった。短い説明を添えると、来場者との会話につながった。'
    : preparation === 'prepare-display' || life.ability('communication') >= 3
      ? '写真を歩く順に並べ、場所の説明を添えた。来場者が町を思い浮かべながら見てくれた。'
      : '景色の広がりは伝わった。来場者に主役を聞かれ、撮りたかった木の話を付け加えた。';
  if (actionId === 'lower') return preparation === 'prepare-ensemble' || life.ability('creativity') >= 3
    ? '練習で確かめたバランスに戻すと、歌と楽器が重なりすぎずに聞こえた。仲間と合図を交わして最後まで演奏した。'
    : 'ギターを少し下げると歌が聞こえた。入りが一度ずれたが、仲間の合図で合わせ直せた。';
  return '歌を上げると声は通ったが、全体も大きくなった。曲間で客席のアオイの感想を聞き、ほかの音を下げて次の曲へ進んだ。';
}

function bandLevels(guitar = 8, vocal = 4): HTMLElement {
  const levels = make('div'); levels.dataset.schoolBandLevels = 'true';
  levels.append(make('p', '音量の目安（0〜10）'));
  for (const [name, amount] of [['歌', vocal], ['ギター', guitar], ['ドラム', 5]] as const) {
    const row = make('div'); row.style.display = 'grid'; row.style.gridTemplateColumns = '4em 1fr 2em'; row.style.alignItems = 'center'; row.style.gap = '8px';
    const meter = make('meter'); meter.min = 0; meter.max = 10; meter.value = amount; meter.style.width = '100%';
    meter.setAttribute('aria-label', `${name}の音量 ${amount} / 10`); row.append(make('span', name), meter, make('span', String(amount))); levels.append(row);
  }
  return levels;
}

function renderClub(view: HTMLElement, eventId: string, choices: readonly LifeChoiceDef[], life: SchoolState, finish: Finish): void {
  const activityId = eventId === HS_SCHOOL_LIFE.badminton ? 'badminton'
    : eventId === HS_SCHOOL_LIFE.tableTennis ? 'table-tennis'
      : eventId === HS_SCHOOL_LIFE.photography ? 'photography' : 'light-music';
  const item = activities[activityId];
  const current = choices.filter(choice => HS_CURRENT_SCHOOL_CHOICES[eventId].includes(choice.id));
  show(view, 'club-preparation', `${item.title}の準備`, '本番の前に、今日の練習・準備で確かめることを決めよう。');
  for (const choice of current) view.append(action(`club-prepare-${choice.id}`, choice.label, () => {
    const visuals = activityVisual(activityId);
    show(view, 'club-practice', 'まず、練習で試してみる', item.question, visuals);
    for (const option of item.options) view.append(action(`club-practice-${option.id}`, option.label, () => {
      show(view, 'club-practice-result', '練習で分かったこと', option.result, ...changedVisual(activityId, option.id),
        make('p', choice.id === 'prepare-balance' ? 'このあとは時間を決めて課題に取り組んだ。短い練習を続け、本番の日を迎える。'
          : '部の仲間と同じ動きや見せ方を繰り返し確かめ、本番の日を迎える。'),
        action('club-performance', activityId === 'photography' ? '数週間後・展示当日へ' : activityId === 'light-music' ? '数週間後・ライブ当日へ' : '数週間後・大会当日へ', () => {
          const question = activityId === 'badminton' ? '試合中、ペアが前に出た。返ってきたシャトルをどう返す？'
            : activityId === 'table-tennis' ? '試合中、相手が左側へ寄っている。次の返球は？'
              : activityId === 'photography' ? '来場者が足を止めた。写真のどこを見てもらう？'
                : '本番の音出しで、ギターが歌より大きく聞こえる。どう調整する？';
          const options = activityId === 'badminton' ? [['cover', '声をかけて深く返し、守る場所を分ける'], ['attack', 'すぐに強いショットを打つ']]
            : activityId === 'table-tennis' ? [['open', '空いている右側を狙う'], ['rally', '中央へ返し、ラリーを続ける']]
              : activityId === 'photography' ? [['detail', '木の光や形が見える一枚を前に出す'], ['route', '広い風景を道順と一緒に紹介する']]
                : [['lower', 'ギターを下げ、全員で音を確かめる'], ['raise', '歌の音量を上げてみる']];
          show(view, 'club-performance', item.title + 'の本番', question,
            activityId === 'photography' ? photoComparison() : activityId === 'light-music' ? bandLevels() : activityPicture(activityId, true));
          for (const [id, label] of options) view.append(action(`club-perform-${id}`, label, () => {
            show(view, 'club-result', '本番の反応', highSchoolClubResponse(eventId, choice.id, id, life), ...changedVisual(activityId, id),
              make('p', activityId === 'badminton' || activityId === 'table-tennis' ? '応援に来たハルと、次に練習したいことを話した。'
                : '見に来てくれたアオイに感想を聞き、部の仲間とも振り返った。'), finish(choice.id, '振り返りを終える'));
          }));
        }));
    }));
  }));
}

function renderPartTime(view: HTMLElement, choices: readonly LifeChoiceDef[], finish: Finish): void {
  let shelf = false, register = false;
  const status = make('p'); status.setAttribute('role', 'status');
  const shelfInfo = make('p', '売場の値札：未確認');
  const registerInfo = make('p', 'レジ画面：未確認');
  const options = choices.filter(choice => HS_PART_TIME_CHOICES.some(id => id === choice.id));
  const buttons = options.map(choice => action(`work-approach-${choice.id}`, choice.label, () => {
    if (!shelf || !register) return;
    show(view, 'work-confirmed', '店長と確認した', '商品番号は同じ。売場の値札が古く、レジの登録は更新済みだった。店長が売場とレジを確認し、今回は売場に表示した180円で会計するよう案内した。',
      table(['会計', '金額'], [['菓子パン K-014', '180円'], ['受け取ったお金', '200円'], ['お釣り', '20円']]),
      action('work-change', 'お釣り20円を確認して渡す', () => {
        show(view, 'work-first-shift', '最初のシフトを終えた', '会計を確かめ、先輩が袋詰めをした。今日は教わった手順をメモして帰宅する。給料は一回の会計ではなく、続けて働いた期間に対して受け取る。',
          action('work-payday', '学校に合わせて勤務を続け、ひと月後へ', () => {
            show(view, 'work-payday', '初めての給料日', '店長と勤務の記録を照合した。今月の給料は3万円。次の月も学校の予定を優先してシフトを相談する。',
              table(['給与明細', '金額'], [['今月の支給額', '30,000円']]), finish(choice.id, '明細を確認して給料を受け取る'));
          }));
      }));
  }));
  const update = () => {
    shelfInfo.textContent = shelf ? '売場の値札：菓子パン K-014／180円' : '売場の値札：未確認';
    registerInfo.textContent = register ? 'レジ画面：菓子パン K-014／200円' : 'レジ画面：未確認';
    status.textContent = shelf && register ? '同じ K-014 なのに、売場は180円、レジは200円。会計を止めて確認しよう。'
      : '売場とレジの両方を見て、商品番号と値段を比べよう。';
    for (const button of buttons) button.disabled = !shelf || !register;
  };
  show(view, 'work-check', '最初のレジ練習', 'お客さんは菓子パンを一つ持ってきた。まだ会計は確定していない。',
    action('work-inspect-shelf', '売場の値札を見る', () => { shelf = true; update(); }), shelfInfo,
    action('work-inspect-register', 'レジの商品を読み取る', () => { register = true; update(); }), registerInfo, status, ...buttons);
  update();
}

/** The existing sign controls remain available; this sheet explains what the chosen project needs. */
export function highSchoolFestivalPreparation(life: Pick<LifeState, 'chose'>): HTMLElement {
  const cafe = highSchoolFestivalPlan(life) !== 'play';
  const studied = ['solve', 'discuss', 'diagram'].some(id => life.chose(HS_SCHOOL_LIFE.lesson, id));
  const section = make('section'); section.className = 'evidence-composer';
  section.dataset.hsFestivalProject = cafe ? 'cafe' : 'play';
  section.append(make('h2', cafe ? '喫茶店の準備メモ' : 'クラス劇の準備メモ'),
    make('p', cafe ? `${studied ? '授業で売上と材料費を分けて考えたことを思い出した。' : ''}仕入れの費用はクラスで確認した。案内板には店名と入口を大きく書く。注文票には番号・品物・個数を残し、配膳の担当と照合する。`
      : '案内板には演目と開演時刻を大きく書く。舞台袖には「暗転→小道具→照明」の合図表を置く。'),
    table(cafe ? ['注文票', '内容'] : ['順番', '合図'], cafe
      ? [['14番', '紅茶1杯・ケーキ2皿'], ['15番', 'コーヒー2杯']]
      : [['1', '役者がはけて暗転'], ['2', '椅子を2脚置き、担当が合図'], ['3', '照明をつけて次の場面へ']]));
  return section;
}

function renderFestivalDay(view: HTMLElement, choices: readonly LifeChoiceDef[], life: SchoolState, finish: Finish): void {
  const cafe = highSchoolFestivalPlan(life) !== 'play';
  show(view, 'festival-role', cafe ? 'クラス喫茶店・当日' : 'クラス劇・当日', cafe
    ? '案内板を見たお客さんが入ってきた。準備した注文票を使い、クラスの仲間と店を回そう。'
    : '客席にお客さんがそろった。準備した合図表を使い、クラスの仲間と舞台を進めよう。');
  for (const choice of choices.filter(item => ['role', 'help'].includes(item.id))) view.append(action(`festival-role-${choice.id}`,
    cafe ? choice.id === 'role' ? '注文票を確認して配膳する' : '混み合った入口と調理の担当をつなぐ'
      : choice.id === 'role' ? '舞台袖で場面転換を担当する' : '小道具の担当を手伝う', () => {
        const status = make('p'); status.setAttribute('role', 'status');
        const role = choice.id === 'role';
        const question = cafe ? role ? '14番のお客さんの席へ運ぶトレーはどれ？' : '14番の飲み物はできたが、ケーキは準備中。入口にも待つ人がいる。どう伝える？'
          : role ? '役者は舞台からはけた。椅子はまだ置かれていない。次の合図は？' : '次の場面で使う帽子が、予定のかごにない。どう動く？';
        const work = cafe ? table(['注文番号', '注文内容'], [['14番', '紅茶1杯・ケーキ2皿'], ['15番', 'コーヒー2杯']])
          : table(['進行表', '状態'], [['暗転', '完了'], ['椅子を2脚置く', 'これから'], ['照明をつける', '担当の合図を待つ']]);
        const options = cafe ? role ? [['correct', '紅茶1杯・ケーキ2皿のトレー'], ['retry', 'コーヒー2杯のトレー']]
          : [['correct', '注文番号と準備状況を担当へ伝え、待ち時間を案内する'], ['retry', '完成した別の注文を14番の席へ運ぶ']]
          : role ? [['correct', '椅子を置き、担当の合図を確認する'], ['retry', 'すぐに照明をつける']]
            : [['correct', '予備の小道具箱を担当と確認する'], ['retry', '相談せず、帽子を使う場面を省く']];
        show(view, 'festival-work', cafe ? '注文と担当を照合する' : '進行表と担当を照合する', question, work, status);
        for (const [id, label] of options) view.append(action(`festival-work-${id}`, label, () => {
          if (id === 'retry') { status.textContent = cafe ? '注文番号が違うと別のお客さんへ届いてしまう。14番の注文票をもう一度確かめよう。'
            : 'まだ準備が整っていない。進行表と担当の合図を確認し、舞台の仲間に伝えよう。'; return; }
          show(view, 'festival-result', cafe ? 'お客さんに注文が届いた' : '次の場面へつながった', cafe
            ? '番号と注文がそろい、待っていた席へ正しい品物を届けられた。入口のアオイにも空いた席を伝え、次のお客さんを案内した。'
            : '小道具と担当の合図がそろい、照明がついた。役者が次の場面へ進み、客席から拍手が聞こえた。',
            make('p', '当番を交代し、終了後はみんなで片付けた。クラス写真は、写る人に確認してから撮影した。'), finish(choice.id, '片付けを終え、クラス写真を見る'));
        }));
      }));
}

/** Work stays provisional until the last button; reopening cannot duplicate growth, wages, or memories. */
export function renderHighSchoolSchoolChoice(container: HTMLElement, pending: PendingLifeChoice,
  choose: (id: string) => void, life: SchoolState): boolean {
  const { id, choices = [] } = pending.event;
  if (renderHighSchoolSports(container, pending, choose)) return true;
  const club = Object.hasOwn(HS_CURRENT_SCHOOL_CHOICES, id);
  if (!club && id !== HS_SCHOOL_LIFE.lesson && id !== HS_SCHOOL_LIFE.activity && id !== HS_PART_TIME_ID
    && id !== HS_SCHOOL_LIFE.festivalDay && id !== HS_FESTIVAL_MATERIALS_ID) return false;
  if (id === HS_FESTIVAL_MATERIALS_ID) { container.append(highSchoolFestivalPreparation(life)); return false; }
  const view = make('section'); view.className = 'evidence-composer hs-school-exercise'; view.dataset.hsSchoolEvent = id;
  let committed = false;
  const finish: Finish = (choiceId, label = 'この行動を終える') => {
    const button = action('finish', label, () => {
      if (committed) return;
      committed = true;
      for (const candidate of view.querySelectorAll<HTMLButtonElement>('button')) candidate.disabled = true;
      choose(choiceId);
    });
    button.dataset.choiceId = choiceId;
    return button;
  };
  if (club) renderClub(view, id, choices, life, finish);
  else if (id === HS_SCHOOL_LIFE.lesson) renderLesson(view, choices, finish);
  else if (id === HS_SCHOOL_LIFE.activity) renderActivities(view, choices, finish);
  else if (id === HS_PART_TIME_ID) renderPartTime(view, choices, finish);
  else renderFestivalDay(view, choices, life, finish);
  container.append(view);
  return true;
}
