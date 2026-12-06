/**
 * 人生イベントの選択肢の表示と入力。
 * 導入の会話が終わったら、問いかけを既存の会話欄に出し、その上に選択肢を重ねる。
 * 選択中は会話欄・ボタン・キーの既定の動作（会話を進める等）を止め、選択を確定するまで探索に戻さない。
 * 既存の会話欄・入力処理（hud.ts・controller.ts）は変更せず、ここだけで完結させる。
 */
import type { LifeEventDirector, LifeEventOutcome, PendingLifeChoice } from '../events/director';
import { lifeChangeText } from '../life/progress';
import type { Game } from '../session/game';
import { $ } from './dom';
import { LIFE_CHECK_NOTICE, LIFE_CHECK_RETRY_NOTICE, LIFE_CHECK_SHARED_NOTICE, lifeCheckDetails } from './life-check-preview';
import './life-event.css';
import './life-check-preview.css';

export type RenderLifeChoiceContent = (container: HTMLElement, pending: PendingLifeChoice, choose: (choiceId: string) => void) => boolean;

const UP_KEYS = new Set(['ArrowUp', 'KeyW']);
const DOWN_KEYS = new Set(['ArrowDown', 'KeyS']);
const CONFIRM_KEYS = new Set(['Enter', 'NumpadEnter', 'Space', 'KeyZ']);
/** 選択中も使える画面上のボタン（やり直し・タッチ操作の切替）。 */
const ALLOWED_OUTSIDE = '#btn-reset, #btn-touch, #btn-log';

/** Wrap-around cursor movement over a list of the given length. */
export function stepSelection(index: number, delta: number, length: number): number {
  return length ? (((index + delta) % length) + length) % length : 0;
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
    this.help.innerHTML = '<span class="choice-key-help">↑↓：えらぶ　Z / Space / Enter：けってい</span><span class="choice-touch-help">選択肢をタップ</span>';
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
    this.speaker = pending.speaker ?? event.speaker ?? this.game.world.areas.get(pending.areaId)?.interactions
      .find(i => i.id === pending.interactionId)?.name ?? '';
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
      this.list.querySelector<HTMLElement>('button:not(:disabled), input:not(:disabled), [tabindex="0"]')?.focus({ preventScroll: true });
      return;
    }

    const choices = event.choices ?? [];
    const checks = choices.flatMap(choice => choice.check ?? []);
    this.root.classList.toggle('has-check', Boolean(checks.length));
    if (checks.length) {
      this.notes.hidden = false;
      const notices = [LIFE_CHECK_NOTICE];
      if (checks.some((check, i) => checks.slice(0, i).some(other => other.id === check.id && (other.attempt ?? 1) === (check.attempt ?? 1)))) {
        notices.push(LIFE_CHECK_SHARED_NOTICE);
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
    const hasDefer = checks.length > 0 && choices.some(choice => choice.defer);
    this.root.classList.toggle('has-defer', hasDefer);
    this.deferFooter.hidden = !hasDefer;
    this.buttons = choices.map((choice, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'life-choice-option';
      const label = document.createElement('span');
      label.textContent = choice.label;
      button.append(label);
      if (choice.check) button.append(lifeCheckDetails(this.director.state.previewCheck(choice.check)));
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
    this.select(0, false);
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
    if (this.custom && event.target instanceof HTMLElement && this.list.contains(event.target) &&
        event.target.closest('button, input, textarea, select')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code);
    if (UP_KEYS.has(event.code)) this.select(stepSelection(this.selected, -1, this.buttons.length));
    else if (DOWN_KEYS.has(event.code)) this.select(stepSelection(this.selected, 1, this.buttons.length));
    else if (CONFIRM_KEYS.has(event.code)) this.confirmSelected();
    else if (digit && this.buttons[Number(digit[1]) - 1]) this.choose(this.buttons[Number(digit[1]) - 1].dataset.choiceId!);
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
    else if (touchButton.dataset.dir === 'up') this.select(stepSelection(this.selected, -1, this.buttons.length));
    else if (touchButton.dataset.dir === 'down') this.select(stepSelection(this.selected, 1, this.buttons.length));
  }
}
