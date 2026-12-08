import type { RenderLifeChoiceContent } from '../../ui/life-event-panel';
import { renderJuniorHighExam } from './jh-exam-controls';
import { renderCatchball } from './jh-park-catch-controls';
import { HS_PARK_GUIDE_CATCH_ID, HS_PARK_GUIDE_ID, HS_PARK_MAP_ID, JH_PARK_PROJECT_ID } from './jh-park-project';
import { renderJuniorHighPractice } from './jh-practice-controls';
import './jh-park-controls.css';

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

/** 中学の公園はキャッチボール、高校の続きは二つの計画を比べる画面を出す。 */
export const renderParkChoiceContent: RenderLifeChoiceContent = (container, pending, choose) => {
  if (renderJuniorHighExam(container, pending, choose)) return true;
  if (renderJuniorHighPractice(container, pending, choose)) return true;
  if (pending.event.id === HS_PARK_MAP_ID || pending.event.id === HS_PARK_GUIDE_ID ||
      pending.event.id === HS_PARK_GUIDE_CATCH_ID) {
    return renderHighSchoolPlan(container, pending, choose);
  }
  if (pending.event.id !== JH_PARK_PROJECT_ID) return false;
  return renderCatchball(container, choose);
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
