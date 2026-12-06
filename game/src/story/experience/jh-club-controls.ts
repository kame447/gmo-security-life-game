import type { PlayerAppearance } from '../../core/appearance';
import type { PendingLifeChoice } from '../../events/director';
import { playCutscene } from '../../scenes/cutscene';
import { storyCutscene } from '../../scenes/library';
import { JH_CLUB_ID } from './jh-club';
import './jh-club-controls.css';

const GROUPS = [
  { label: '運動部', effect: '体力・アオイとの交流',
    trials: [{ id: 'soccer', label: 'サッカー部' }, { id: 'basketball', label: 'バスケ部' }] },
  { label: '文化部', effect: '創造力・アオイとの交流',
    trials: [{ id: 'drawing', label: '美術部' }, { id: 'music', label: '吹奏楽部' }] },
] as const;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, content?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  return node;
}

function button(label: string, run: () => void): HTMLButtonElement {
  const node = el('button', label);
  node.type = 'button';
  node.addEventListener('click', run);
  return node;
}

/** The footage can be replayed. Submitting an application is the only state-changing action. */
export function renderClubChoiceContent(
  container: HTMLElement,
  pending: PendingLifeChoice,
  choose: (choiceId: string) => void,
  appearance: PlayerAppearance,
): boolean {
  if (pending.event.id !== JH_CLUB_ID) return false;
  const root = el('section');
  root.className = 'club-visit';
  const overview = el('div');
  overview.className = 'club-overview';
  const status = el('p', '気になる活動を試して、放課後の過ごし方を決めよう。');
  status.setAttribute('role', 'status');
  const clip = el('div');
  clip.hidden = true;
  for (const group of GROUPS) {
    const section = el('section');
    section.className = 'club-group';
    const trials = el('div');
    trials.className = 'club-trials';
    for (const trial of group.trials) {
      const trigger = button(trial.label + 'を体験する', () => {
        const scene = storyCutscene(trial.id, appearance, 'junior-high');
        overview.hidden = true;
        clip.hidden = false;
        playCutscene(clip, scene, () => {
          clip.replaceChildren();
          clip.hidden = true;
          overview.hidden = false;
          status.textContent = scene.shots.at(-1)!.caption;
          trigger.classList.add('club-tried');
          trigger.textContent = trial.label + 'をもう一度';
          trigger.focus({ preventScroll: true });
        });
      });
      trigger.dataset.clubTrial = trial.id;
      trials.append(trigger);
    }
    section.append(el('h3', group.label), el('p', group.effect), trials);
    overview.append(section);
  }

  const submit = el('div');
  submit.className = 'club-submit';
  for (const choice of pending.event.choices ?? []) {
    const label = choice.id === 'none' ? '部活に入らない' : choice.label + 'の入部届を出す';
    const trigger = button(label, () => choose(choice.id));
    trigger.className = 'life-choice-option';
    trigger.dataset.choiceId = choice.id;
    submit.append(trigger);
  }
  overview.append(status, el('h3', '希望を提出する'), submit);
  root.append(overview, clip);
  container.replaceChildren(root);
  return true;
}
