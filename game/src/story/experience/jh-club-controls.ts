import type { PlayerAppearance } from '../../core/appearance';
import type { PendingLifeChoice } from '../../events/director';
import { playCutscene } from '../../scenes/cutscene';
import { storyCutscene } from '../../scenes/library';
import { renderJuniorHighGift } from './jh-gift-controls';
import { CLUB_GROUPS, JH_CLUB_ID, SELECTABLE_CLUB_IDS } from './jh-club';
import './jh-club-controls.css';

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
  if (renderJuniorHighGift(container, pending, choose)) return true;
  if (pending.event.id !== JH_CLUB_ID) return false;
  const root = el('section');
  root.className = 'club-visit';
  // Opening a choice must not focus a submit button. Keyboard navigation begins only on demand.
  root.tabIndex = -1;
  root.dataset.lifeChoiceInitialFocus = '';
  root.addEventListener('keydown', event => {
    if (event.repeat && ['Enter', 'NumpadEnter', 'Space', 'KeyZ'].includes(event.code)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  const overview = el('div');
  overview.className = 'club-overview';
  const body = el('div');
  body.className = 'club-overview-body';
  const status = el('p', '気になる活動を試して、放課後の過ごし方を決めよう。');
  status.setAttribute('role', 'status');
  status.className = 'club-status';
  const clip = el('div');
  clip.hidden = true;
  for (const group of CLUB_GROUPS) {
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
          root.focus({ preventScroll: true });
        });
      });
      trigger.dataset.clubTrial = trial.id;
      trials.append(trigger);
    }
    section.append(el('h3', group.label), el('p', group.effect), trials);
    body.append(section);
  }

  const submit = el('div');
  submit.className = 'club-submit';
  const confirmation = el('section');
  confirmation.className = 'club-confirmation';
  confirmation.hidden = true;
  confirmation.tabIndex = -1;
  const question = el('h3');
  question.id = 'club-confirm-question';
  confirmation.setAttribute('aria-labelledby', question.id);
  const detail = el('p', '決定すると入部先が確定します。');
  detail.className = 'club-status';
  let selected: string | undefined;
  let committed = false;
  const back = button('選び直す', () => {
    if (committed) return;
    selected = undefined;
    confirmation.hidden = true;
    overview.hidden = false;
    root.focus({ preventScroll: true });
  });
  const yes = button('この内容で決定', () => {
    if (!selected || committed || confirmation.hidden) return;
    committed = true;
    choose(selected);
  });
  yes.dataset.clubConfirm = '';
  back.dataset.clubCancel = '';
  const actions = el('div');
  actions.className = 'club-confirm-actions';
  actions.append(back, yes);
  confirmation.append(question, actions, detail);
  for (const choice of pending.event.choices ?? []) {
    if (!SELECTABLE_CLUB_IDS.includes(choice.id)) continue;
    const label = choice.id === 'none' ? '部活に入らない' : choice.label;
    const trigger = button(label, () => {
      if (committed || overview.hidden) return;
      selected = choice.id;
      question.textContent = choice.id === 'none' ? '部活に入らずに進みますか？' : choice.label + 'に入部しますか？';
      overview.hidden = true;
      confirmation.hidden = false;
      // Neither confirm nor cancel is selected by default, even for keyboard players.
      confirmation.focus({ preventScroll: true });
    });
    trigger.className = 'life-choice-option';
    trigger.dataset.clubChoice = choice.id;
    submit.append(trigger);
  }
  body.append(el('h3', '入部先を選ぶ'), submit);
  // Leave the playback button's bottom strip non-interactive after returning.
  overview.append(body, status);
  root.append(overview, clip, confirmation);
  container.replaceChildren(root);
  return true;
}
