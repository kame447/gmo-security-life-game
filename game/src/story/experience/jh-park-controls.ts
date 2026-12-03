import type { RenderLifeChoiceContent } from '../../ui/life-event-panel';
import { JH_PARK_PROJECT_ID } from './jh-park-project';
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
