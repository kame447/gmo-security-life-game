import type { RenderLifeChoiceContent } from '../../ui/life-event-panel';
import { renderJuniorHighExam } from './jh-exam-controls';
import { renderJuniorHighPractice } from './jh-practice-controls';
import { HS_PARK_GUIDE_ID, HS_PARK_MAP_ID, JH_PARK_PROJECT_ID } from './jh-park-project';
import './jh-park-controls.css';

type Route = 'map' | 'organize';
const landmarks = ['入口', '川沿いの道', 'ベンチ', '広場'] as const;
const activities = ['鬼ごっこ', 'お絵描き', 'ひと休み'] as const;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label: string, action: () => void): HTMLButtonElement {
  const node = element('button', label);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

/** A reversible plan before the existing, single choice is committed. */
export const renderParkChoiceContent: RenderLifeChoiceContent = (container, pending, choose) => {
  if (renderJuniorHighExam(container, pending, choose)) return true;
  if (renderJuniorHighPractice(container, pending, choose)) return true;
  if (pending.event.id === HS_PARK_MAP_ID || pending.event.id === HS_PARK_GUIDE_ID) {
    return renderHighSchoolPlan(container, pending, choose);
  }
  if (pending.event.id !== JH_PARK_PROJECT_ID) return false;
  let route: Route | undefined;
  let selected: string[] = [];
  let committed = false;
  const root = element('section');
  root.className = 'park-project';
  const tabs = element('div');
  tabs.className = 'park-project-tabs';
  const mapTab = button('地図を作る', () => switchRoute('map'));
  mapTab.dataset.parkRoute = 'map';
  const playTab = button('遊ぶ順番を考える', () => switchRoute('organize'));
  playTab.dataset.parkRoute = 'organize';
  tabs.append(mapTab, playTab);
  const instruction = element('p', 'どちらの準備をする？');
  const workspace = element('div');
  const preview = element('p', 'まだ準備を始めていません。');
  preview.className = 'park-project-preview';
  preview.setAttribute('role', 'status');
  const undo = button('ひとつ戻す', () => { selected.pop(); update(); });
  undo.dataset.parkUndo = 'true';
  const confirm = button('この計画で決める', () => {
    if (committed || !route || !ready()) return;
    committed = true;
    choose(route);
  });
  const defer = button('今日はまた今度', () => {
    if (committed) return;
    committed = true;
    choose('later');
  });
  defer.dataset.choiceId = 'later';
  const footer = element('div');
  footer.className = 'park-project-footer';
  footer.append(undo, confirm, defer);
  root.append(tabs, instruction, workspace, preview, footer);
  container.replaceChildren(root);

  function ready() { return route === 'map' ? selected.length === 2 : route === 'organize' && selected.length === activities.length; }

  function update() {
    for (const item of workspace.querySelectorAll<HTMLButtonElement>('button')) {
      const value = item.dataset.parkItem!;
      const index = selected.indexOf(value);
      item.setAttribute('aria-pressed', String(index !== -1));
      item.textContent = index < 0 ? value : (index + 1) + '：' + value;
      item.disabled = index === -1 && ready();
    }
    preview.textContent = selected.length ? selected.join(route === 'map' ? ' ・ ' : ' → ') :
      route ? 'まだ選んでいません。' : 'まだ準備を始めていません。';
    undo.disabled = !selected.length;
    confirm.disabled = !ready();
    if (route) confirm.dataset.choiceId = route;
    else delete confirm.dataset.choiceId;
  }

  function switchRoute(next: Route) {
    if (route === next || committed) return;
    route = next;
    selected = [];
    mapTab.setAttribute('aria-pressed', String(next === 'map'));
    playTab.setAttribute('aria-pressed', String(next === 'organize'));
    instruction.textContent = next === 'map'
      ? '案内に載せたい目印を２つ選ぼう。公園の簡単な見取り図です。'
      : 'みんなで遊ぶ３つの活動を、好きな順番に並べよう。';
    workspace.className = next === 'map' ? 'park-project-map' : 'park-project-activities';
    const items = next === 'map' ? landmarks : activities;
    workspace.replaceChildren(...items.map(value => {
      const item = button(value, () => {
        if (selected.includes(value)) selected = selected.filter(x => x !== value);
        else if (!ready()) selected.push(value);
        update();
      });
      item.dataset.parkItem = value;
      return item;
    }));
    update();
  }

  mapTab.setAttribute('aria-pressed', 'false');
  playTab.setAttribute('aria-pressed', 'false');
  update();
  return true;
};


interface Plan {
  id: string;
  heading: string;
  summary: string;
  steps: readonly string[];
  detail: readonly string[];
}

const mapPlans: readonly Plan[] = [
  { id: 'landmarks', heading: '目印を大きく描く', summary: '初めて来る人に、曲がる場所を伝えやすい案内。',
    steps: ['駅の時計', '交差点', '本屋の看板'],
    detail: ['駅の時計を集合場所にする。', '交差点では目立つ建物を目印にする。', '本屋の看板をゴールの目印にする。'] },
  { id: 'walkable', heading: '歩きやすい道を考える', summary: '歩く速さや休憩したい場所に合わせた案内。',
    steps: ['駅の出口', '公園のベンチ', '本屋の入口'],
    detail: ['段差の少ない出口を案内する。', '途中で休める場所を案内する。', 'ゆっくり歩ける道から本屋へ向かう。'] },
];
const guidePlans: readonly Plan[] = [
  { id: 'pair', heading: '人をつなぐ', summary: 'ひとりで来た新入生が話に入りやすいようにする。',
    steps: ['好きなことを聞く', '先輩と組を作る', '一緒に活動する'],
    detail: ['運動や絵など興味を聞く。', '興味の近い先輩を紹介する。', '話しながら活動場所へ向かう。'] },
  { id: 'setup', heading: '場所と道具を整える', summary: '新入生が迷わず活動を始められるようにする。',
    steps: ['入口の案内係', '道具の準備係', '活動場所の担当'],
    detail: ['入口で来た人を迎える。', '必要な道具を人数分用意する。', '活動場所を分かりやすく案内する。'] },
];

/** The two follow-up activities offer different practical plans, not just score choices.
 * Inspecting or switching a plan never calls choose; only explicit adoption commits the old ID.
 */
function renderHighSchoolPlan(container: HTMLElement, pending: Parameters<RenderLifeChoiceContent>[1],
  choose: Parameters<RenderLifeChoiceContent>[2]): boolean {
  const isMap = pending.event.id === HS_PARK_MAP_ID;
  const plans = isMap ? mapPlans : guidePlans;
  let committed = false;
  const root = element('section');
  root.className = 'park-project park-followup';
  root.append(element('p', isMap ? '案内を使う人を想像して、２つの見取り図を比べよう。'
    : '新入生を迎える当日の準備を、２つの進め方から考えよう。'));
  const comparison = element('div');
  comparison.className = 'park-followup-comparison';
  for (const plan of plans) {
    const card = element('section');
    card.className = 'park-followup-card';
    card.append(element('h3', plan.heading), element('p', plan.summary));
    const steps = element('div');
    steps.className = 'park-followup-steps';
    const detail = element('p', '各場所・担当を選ぶと、具体的な準備を確認できます。');
    detail.className = 'park-followup-detail';
    detail.setAttribute('role', 'status');
    const nodes = plan.steps.map((name, index) => {
      const node = button(name, () => {
        nodes.forEach((other, i) => other.setAttribute('aria-pressed', String(i === index)));
        detail.textContent = plan.detail[index];
      });
      node.dataset.parkPreview = plan.id + '-' + index;
      node.setAttribute('aria-pressed', 'false');
      return node;
    });
    steps.append(...nodes);
    const adopt = button('この計画で進める', () => {
      if (committed) return;
      committed = true;
      choose(plan.id);
    });
    adopt.dataset.choiceId = plan.id;
    adopt.setAttribute('aria-label', plan.heading + '：この計画で進める');
    card.append(steps, detail, adopt);
    comparison.append(card);
  }
  const defer = button('今日はまた今度', () => {
    if (committed) return;
    committed = true;
    choose('later');
  });
  defer.dataset.choiceId = 'later';
  root.append(comparison, defer);
  container.replaceChildren(root);
  return true;
}
