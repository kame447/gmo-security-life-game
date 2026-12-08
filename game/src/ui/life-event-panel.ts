/**
 * 人生イベントの選択肢の表示と入力。
 * 導入の会話が終わったら、問いかけを既存の会話欄に出し、その上に選択肢を重ねる。
 * 選択中は会話欄・ボタン・キーの既定の動作（会話を進める等）を止め、選択を確定するまで探索に戻さない。
 * 既存の会話欄・入力処理（hud.ts・controller.ts）は変更せず、ここだけで完結させる。
 */
import type { LifeEventDirector, LifeEventOutcome, PendingLifeChoice } from '../events/director';
import { lifeChangeText } from '../life/progress';
import { voluntaryCostYen } from '../story/score';
import type { InteractionDef } from '../core/types';
import type { Game } from '../session/game';
import { $ } from './dom';
import { JH_ESTIMATE_LABEL, LIFE_CHECK_NOTICE, LIFE_ESTIMATE_NOTICE, LIFE_CHECK_RETRY_NOTICE, lifeCheckDetails, lifeCheckProbabilityLabel, lifeCheckSharedNotice } from './life-check-preview';
import './life-event.css';
import './life-check-preview.css';

export type RenderLifeChoiceContent = (container: HTMLElement, pending: PendingLifeChoice, choose: (choiceId: string) => void) => boolean;

/** 縦に並ぶ選択肢も横に並ぶ選択肢も同じ操作で選べるよう、左右キーも前後の移動に使う。 */
const UP_KEYS = new Set(['ArrowUp', 'KeyW', 'ArrowLeft', 'KeyA']);
const DOWN_KEYS = new Set(['ArrowDown', 'KeyS', 'ArrowRight', 'KeyD']);
const CONFIRM_KEYS = new Set(['Enter', 'NumpadEnter', 'Space', 'KeyZ']);
/** 選択中も使える画面上のボタン（やり直し・タッチ操作の切替）。 */
const ALLOWED_OUTSIDE = '#btn-reset, #btn-touch, #btn-log';

/** Wrap-around cursor movement over a list of the given length. */
export function stepSelection(index: number, delta: number, length: number): number {
  return length ? (((index + delta) % length) + length) % length : 0;
}

/** 導入と同じ呼び名で話すため、相手の名前は actorName（名前を知った後はハルなど）で解決する。 */
export function lifeEventSpeaker(
  pending: Pick<PendingLifeChoice, 'event' | 'speaker' | 'interactionId'>,
  interactions: readonly InteractionDef[] | undefined,
  actorName: (actor: InteractionDef) => string,
): string {
  const actor = interactions?.find(i => i.id === pending.interactionId);
  return pending.speaker ?? pending.event.speaker ?? (actor ? actorName(actor) : '');
}

export class LifeEventPanel {
  private readonly stage = $<HTMLElement>('#stage');
  private readonly canvas = $<HTMLCanvasElement>('#view');
  private readonly root = document.createElement('div');
  private readonly scroll = document.createElement('div');
  private readonly deferFooter = document.createElement('div');
  private readonly list = document.createElement('div');
  private readonly notes = document.createElement('div');
  private readonly wallet = document.createElement('div');
  private readonly help = document.createElement('div');
  private custom = false;
  private buttons: HTMLButtonElement[] = [];
  private selected = 0;
  private active: PendingLifeChoice | null = null;
  private speaker = '';

  constructor(
    private readonly game: Game,
    private readonly director: LifeEventDirector,
    private readonly onResolved?: (outcome: LifeEventOutcome) => void,
    private readonly isHistoryOpen: () => boolean = () => false,
    private readonly renderChoiceContent?: RenderLifeChoiceContent,
  ) {
    this.root.id = 'life-choice';
    this.root.className = 'panel';
    this.root.hidden = true;
    this.list.setAttribute('role', 'group');
    this.help.className = 'life-choice-help';
    this.help.innerHTML = '<span class="choice-key-help">↑↓←→：えらぶ　Z / Space / Enter：けってい</span><span class="choice-touch-help">選択肢をタップ</span>';
    this.wallet.className = 'life-choice-wallet';
    this.scroll.className = 'life-choice-scroll';
    this.scroll.append(this.notes, this.list);
    this.deferFooter.className = 'life-choice-defer';
    this.deferFooter.hidden = true;
    this.root.append(this.wallet, this.scroll, this.deferFooter, this.help);
    this.stage.append(this.root);

    // Capture phase: runs before UiController / Hud / Minimap listeners so they cannot advance or close the dialog.
    window.addEventListener('keydown', event => this.onKeyDown(event), true);
    this.stage.addEventListener('click', event => this.guardPointer(event), true);
    this.stage.addEventListener('pointerdown', event => this.guardPointer(event), true);
  }

  get isOpen(): boolean { return !!this.active; }

  /** Call once per frame. Opens the choices after the intro dialog ends; cancels if the dialog was closed elsewhere. */
  update(): void {
    if (this.active) {
      if (!this.game.dialog) { this.director.cancel(); this.close(); }
      return;
    }
    const pending = this.director.pending;
    if (pending && !this.game.dialog) this.open(pending);
  }

  private open(pending: PendingLifeChoice): void {
    const { event } = pending;
    this.active = pending;
    this.speaker = lifeEventSpeaker(pending, this.game.world.areas.get(pending.areaId)?.interactions, actor => this.game.actorName(actor));
    // Reuse the existing dialog box for the question; this also keeps the player still.
    this.game.dialog = { speaker: this.speaker, lines: [event.prompt ?? ''], index: 0,
      sources: [{ voice: 'system', speaker: '選択' }] };
    this.list.setAttribute('aria-label', event.prompt ?? event.title);
    this.notes.hidden = true;
    this.wallet.hidden = !event.showWallet;
    if (event.showWallet) this.wallet.textContent = `所持金 ${this.game.assets.moneyYen.toLocaleString('ja-JP')}円`;
    this.custom = this.renderChoiceContent?.(this.list, pending, id => this.choose(id)) === true;
    this.help.hidden = this.custom;
    this.root.classList.toggle('has-custom-choice', this.custom);
    this.root.hidden = false;
    this.stage.classList.add('life-choosing');
    this.root.scrollTop = 0;
    if (this.custom) {
      (this.list.querySelector<HTMLElement>('[data-life-choice-initial-focus]') ??
        this.list.querySelector<HTMLElement>('button:not(:disabled), input:not(:disabled), [tabindex="0"]'))?.focus({ preventScroll: true });
      return;
    }

    const choices = event.choices ?? [];
    const checks = choices.flatMap(choice => choice.check ?? []);
    const estimates = choices.flatMap(choice => choice.estimate ?? []);
    const hasPreview = checks.length > 0 || estimates.length > 0;
    this.root.classList.toggle('has-check', hasPreview);
    if (hasPreview) {
      this.notes.hidden = false;
      const notices = [checks.length ? LIFE_CHECK_NOTICE : LIFE_ESTIMATE_NOTICE];
      const shared = checks.find((check, i) => checks.slice(0, i).some(other => other.id === check.id && (other.attempt ?? 1) === (check.attempt ?? 1)));
      if (shared) {
        notices.push(lifeCheckSharedNotice(shared.id));
      }
      notices.push(LIFE_CHECK_RETRY_NOTICE);
      for (const text of notices) {
        const note = document.createElement('p');
        note.className = 'life-check-notice';
        note.textContent = text;
        this.notes.append(note);
      }
    }
    // Keep the way back visible while comparing long check previews.
    const hasDefer = hasPreview && choices.some(choice => choice.defer);
    this.root.classList.toggle('has-defer', hasDefer);
    this.deferFooter.hidden = !hasDefer;
    const money = this.game.assets.moneyYen;
    const unaffordable = choices.map(choice => voluntaryCostYen(choice) > money);
    // 全部払えないときは選べなくせず、所持金の範囲で済ませる（行き止まりを作らない）。
    const lockUnaffordable = unaffordable.some(blocked => !blocked);
    this.buttons = choices.map((choice, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'life-choice-option';
      const label = document.createElement('span');
      label.textContent = choice.label;
      button.append(label);
      if (lockUnaffordable && unaffordable[i]) {
        button.disabled = true;
        button.classList.add('is-unaffordable');
        const note = document.createElement('small');
        note.className = 'life-choice-shortage';
        note.textContent = `お金が足りない（所持金 ${money.toLocaleString('ja-JP')}円）`;
        button.append(note);
      }
      if (choice.check) button.append(lifeCheckDetails(this.director.state.previewCheck(choice.check), lifeCheckProbabilityLabel(choice.check.id)));
      else if (choice.estimate) button.append(lifeCheckDetails(this.director.state.previewCheck(choice.estimate), JH_ESTIMATE_LABEL));
      button.dataset.choiceId = choice.id;
      button.addEventListener('click', () => this.choose(choice.id));
      // Do not move the selected row when closing an overlay reveals a button
      // beneath a stationary pointer (or when a touch synthesizes hover).
      button.addEventListener('pointermove', event => {
        if (event.pointerType === 'mouse' && !this.isHistoryOpen() && this.selected !== i) this.select(i);
      });
      return button;
    });
    this.list.replaceChildren(...this.buttons.filter((_, i) => !hasDefer || !choices[i].defer));
    this.deferFooter.replaceChildren(...this.buttons.filter((_, i) => hasDefer && choices[i].defer));
    this.scroll.scrollTop = 0;
    this.select(Math.max(0, this.buttons.findIndex(button => !button.disabled)), false);
  }

  private close(): void {
    this.active = null;
    this.buttons = [];
    this.list.replaceChildren();
    this.notes.replaceChildren();
    this.deferFooter.replaceChildren();
    this.deferFooter.hidden = true;
    this.root.classList.remove('has-check', 'has-custom-choice', 'has-defer');
    this.custom = false;
    this.root.hidden = true;
    this.stage.classList.remove('life-choosing');
  }

  /** Move the cursor, skipping options that cannot be chosen. */
  private step(delta: number): void {
    const length = this.buttons.length;
    let index = this.selected;
    for (let i = 0; i < length; i++) {
      index = stepSelection(index, delta, length);
      if (!this.buttons[index]?.disabled) break;
    }
    this.select(index);
  }

  private select(index: number, scroll = true): void {
    this.selected = index;
    this.buttons.forEach((b, i) => { b.setAttribute('aria-current', String(i === index)); });
    const button = this.buttons[index];
    button?.focus({ preventScroll: true });
    if (scroll && this.root.classList.contains('has-check') && button && !this.deferFooter.contains(button)) {
      button.scrollIntoView({ block: 'nearest' });
    }
  }

  private choose(choiceId: string): void {
    if (!this.active) return;
    if (this.buttons.find(button => button.dataset.choiceId === choiceId)?.disabled) return;
    const outcome = this.director.choose(choiceId);
    const speaker = this.speaker;
    if (!outcome) return;
    this.close();
    const changes = outcome.changes ?? [];
    const sources = [...(outcome.sources ?? outcome.lines.map(() => undefined)),
      ...changes.map(() => ({ voice: 'system' as const, speaker: '成長の記録' }))];
    this.game.dialog = { speaker, lines: [...outcome.lines, ...changes.map(lifeChangeText)], index: 0, sources };
    this.canvas.focus({ preventScroll: true });
    this.onResolved?.(outcome);
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (!this.active || this.isHistoryOpen() || event.code === 'KeyL') return;
    if (event.target instanceof Element && event.target.closest('#local-event-review')) return;
    if (event.code === 'Tab') return; // keep keyboard focus moving between the options
    if (this.custom && (UP_KEYS.has(event.code) || DOWN_KEYS.has(event.code)) && event.code.startsWith('Arrow') &&
        !(event.target instanceof Element && event.target.closest('input, textarea, select'))) {
      // 独自の選択画面（横並び・格子状のボタン）でも矢印キーでフォーカスを移せるようにする。
      event.preventDefault();
      event.stopImmediatePropagation();
      this.moveCustomFocus(event.code, event.target);
      return;
    }
    if (this.custom && event.target instanceof HTMLElement && this.list.contains(event.target) &&
        event.target.closest('button, input, textarea, select')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code);
    if (UP_KEYS.has(event.code)) this.step(-1);
    else if (DOWN_KEYS.has(event.code)) this.step(1);
    else if (CONFIRM_KEYS.has(event.code)) this.confirmSelected();
    else if (digit && this.buttons[Number(digit[1]) - 1]) this.choose(this.buttons[Number(digit[1]) - 1].dataset.choiceId!);
  }

  /** Move focus to the nearest enabled control in the arrow's direction (falls back to document order). */
  private moveCustomFocus(code: string, target: EventTarget | null): void {
    const items = [...this.list.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"]')]
      .filter(item => item.offsetParent !== null || item.getClientRects().length > 0);
    if (!items.length) return;
    const current = target instanceof HTMLElement ? items.indexOf(target) : -1;
    if (current < 0) { items[0].focus({ preventScroll: false }); return; }
    const from = items[current].getBoundingClientRect();
    const dx = code === 'ArrowLeft' ? -1 : code === 'ArrowRight' ? 1 : 0;
    const dy = code === 'ArrowUp' ? -1 : code === 'ArrowDown' ? 1 : 0;
    let best: HTMLElement | undefined;
    let bestScore = Infinity;
    for (const item of items) {
      if (item === items[current]) continue;
      const to = item.getBoundingClientRect();
      const ox = (to.left + to.width / 2) - (from.left + from.width / 2);
      const oy = (to.top + to.height / 2) - (from.top + from.height / 2);
      const along = ox * dx + oy * dy;
      if (along <= 1) continue;
      const across = Math.abs(ox * dy) + Math.abs(oy * dx);
      const score = along + across * 2;
      if (score < bestScore) { bestScore = score; best = item; }
    }
    best ??= items[stepSelection(current, dx + dy < 0 ? -1 : 1, items.length)];
    best.focus({ preventScroll: false });
    best.scrollIntoView?.({ block: 'nearest' });
  }

  private confirmSelected(): void {
    const focused = this.buttons.indexOf(document.activeElement as HTMLButtonElement);
    const id = this.buttons[focused >= 0 ? focused : this.selected]?.dataset.choiceId;
    if (id) this.choose(id);
  }

  /** While choosing, the dialog box, touch pad and map button must not act; the touch pad drives the cursor instead. */
  private guardPointer(event: Event): void {
    if (!this.active || !(event.target instanceof Element)) return;
    const target = event.target;
    if (this.isHistoryOpen()) {
      if (!target.closest('#dialog-log')) { event.preventDefault(); event.stopPropagation(); }
      return;
    }
    if (target.closest('#life-choice') || target.closest(ALLOWED_OUTSIDE)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.type !== 'pointerdown') return;
    const touchButton = target.closest<HTMLElement>('#touch button');
    if (!touchButton) return;
    if (touchButton.dataset.act) this.confirmSelected();
    else if (touchButton.dataset.dir === 'up' || touchButton.dataset.dir === 'left') this.step(-1);
    else if (touchButton.dataset.dir === 'down' || touchButton.dataset.dir === 'right') this.step(1);
  }
}
