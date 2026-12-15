/**
 * UI のモード管理と入力の振り分け。
 * どの画面が前面にあるかを1か所で判定し、キー・タッチ・ボタンをその担当へ渡す。
 */
import type { Facing } from '../core/coords';
import { ACTION_KEYS, BICYCLE_KEYS, Controls, DIRECTION_KEYS, RUN_KEYS } from '../input/controls';
import { sampleStick, StickHold, type StickSample } from '../input/touch-stick';
import './touch-stick.css';
import type { InputState } from '../map/explorer';
import type { Minimap } from '../minimap/view';
import type { Game } from '../session/game';
import type { TrainTravelPanel } from '../travel/panel';
import { $ } from './dom';
import type { ElevatorPanel } from './elevator-panel';
import { ModalPanels, type ModalPanelHost, type ModalPanelId, type ModalPanelRegistration, type UiMode as PanelUiMode } from './modal-panels';

export type UiMode = PanelUiMode | 'map' | 'travel';

const TOUCH_LABELS: Record<Facing, string> = { up: 'うえ', down: 'した', left: 'ひだり', right: 'みぎ' };
const NO_INPUT: InputState = { dir: null, run: false };
// The high-school ceremony opens its own modal while world input is locked.
const DURING_SCHOOL_SEQUENCE = new Set<ModalPanelId>(['log', 'save', 'story-guide', 'story-cutscene']);

export class UiController implements ModalPanelHost {
  private readonly touch = $<HTMLElement>('#touch');
  private readonly touchToggle = $<HTMLButtonElement>('#btn-touch');
  private readonly stage = $<HTMLElement>('#stage');
  private readonly menu = $<HTMLElement>('#menu');
  private readonly panels: ModalPanels;
  private elevator?: ElevatorPanel;
  private previousPanel?: ModalPanelId;
  private readonly stickPointers = new Map<number, StickSample>();
  private readonly manualRunPointers = new Set<number>();
  private readonly stickHold = new StickHold();
  private readonly stick = document.querySelector<HTMLElement>('#touch-stick');

  constructor(
    private readonly game: Game,
    private readonly controls: Controls,
    private readonly canvas: HTMLCanvasElement,
    private readonly minimap?: Minimap,
    private readonly travel?: () => Pick<TrainTravelPanel, 'isOpen' | 'handleKey'> | undefined,
  ) {
    this.panels = new ModalPanels(() => !!this.game.dialog, () => this.clearInput());
  }

  get touchEnabled(): boolean { return this.touch.classList.contains('on'); }

  get mode(): UiMode { return this.minimap?.isOpen ? 'map' : this.travel?.()?.isOpen ? 'travel' : this.panels.mode; }

  installElevator(elevator: ElevatorPanel): void {
    this.elevator = elevator;
    this.registerPanel({ id: 'office-elevator', panel: elevator, open: () => elevator.open(), canOpen: () => elevator.canOpen() });
  }

  registerPanel(registration: ModalPanelRegistration): void {
    if (registration.button && registration.button.parentElement !== this.menu) {
      throw new Error('A modal launch button must be a direct child of #menu');
    }
    const shortcut = registration.shortcut;
    if (shortcut && (DIRECTION_KEYS[shortcut] || ACTION_KEYS.has(shortcut) || RUN_KEYS.has(shortcut) || BICYCLE_KEYS.has(shortcut))) {
      throw new Error(`Shortcut conflicts with game controls: ${shortcut}`);
    }
    this.panels.register(registration);
    if (registration.button) {
      registration.button.dataset.modalTrigger = 'true';
      registration.button.addEventListener('click', () => { this.openPanel(registration.id); });
    }
    this.update();
  }

  openPanel(id: ModalPanelId, openOverride?: () => void): boolean {
    if (this.minimap?.isOpen || this.travel?.()?.isOpen) return false;
    if (this.game.inputLocked && !DURING_SCHOOL_SEQUENCE.has(id)) return false;
    try { return this.panels.open(id, openOverride); }
    finally { this.update(); }
  }

  /** Call after panel state changes and each frame for dialog/availability changes. */
  update(): void {
    const active = this.panels.active;
    const traveling = !!this.travel?.()?.isOpen;
    this.stage.classList.toggle('modal-open', !!active || traveling);
    this.stage.classList.toggle('dialog-open', !!this.game.dialog);
    for (const entry of this.panels.registrations) {
      if (entry.button) entry.button.disabled = traveling || !!this.minimap?.isOpen ||
        (this.game.inputLocked && !DURING_SCHOOL_SEQUENCE.has(entry.id)) || !this.panels.canOpen(entry.id);
    }
    $<HTMLButtonElement>('#btn-reset').disabled = this.game.inputLocked || traveling || !!this.minimap?.isOpen || !!active;
    if (this.previousPanel && !active) {
      this.controls.clear();
      this.focusMap();
    }
    this.previousPanel = active?.id;
    if ((this.stickPointers.size || this.manualRunPointers.size) && !this.canHoldDirection()) this.clearStick();
    else this.syncStickHold();
  }

  /** Movement input for this frame. Held keys survive a dialog; the session itself pauses movement then. */
  movementInput(): InputState {
    const blocked = this.game.inputLocked || this.panels.active || this.minimap?.isOpen || this.travel?.()?.isOpen;
    if (!this.canHoldDirection()) this.clearStick();
    const screenInput = blocked ? NO_INPUT : this.controls.state();
    const current = blocked ? NO_INPUT : this.controls.state('isometric');
    return this.syncStickHold(screenInput.dir) ? { ...current, run: true } : current;
  }

  /** Decide / talk / advance: shared by keys, the dialog box and the touch A button. */
  primaryAction(): void {
    if (this.game.inputLocked && !this.game.dialog) return;
    if (!this.panels.active && !this.minimap?.isOpen && !this.travel?.()?.isOpen) {
      if (!this.game.dialog && this.elevator?.canOpen()) this.openPanel('office-elevator');
      else this.game.action();
    }
    this.update();
  }

  focusMap(): void { this.canvas.focus({ preventScroll: true }); }

  bind(handlers: { onReset: () => void }): void {
    window.addEventListener('keydown', event => this.onKeyDown(event));
    window.addEventListener('keyup', event => {
      this.controls.release(event.code);
      if (DIRECTION_KEYS[event.code]) this.syncStickHold();
    });
    window.addEventListener('blur', () => this.clearInput());
    window.addEventListener('pagehide', () => this.clearStick());
    window.addEventListener('resize', () => this.clearStick());
    document.addEventListener('visibilitychange', () => this.clearStick());
    document.addEventListener('focusin', event => { if (event.target !== this.canvas) this.clearInput(); });
    this.canvas.addEventListener('pointerdown', () => this.focusMap());

    $<HTMLButtonElement>('#btn-reset').addEventListener('click', () => {
      if (this.game.inputLocked || this.panels.active || this.minimap?.isOpen || this.travel?.()?.isOpen) return;
      this.clearInput();
      handlers.onReset();
      this.focusMap();
    });
    this.bindTouch();
    this.update();
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (this.minimap?.isOpen) { this.minimap.handleKey(event); return; }
    const travel = this.travel?.();
    if (travel?.isOpen) {
      try { travel.handleKey(event); }
      finally { this.update(); }
      return;
    }
    if (this.panels.active) {
      try { this.panels.dispatchKey(event); }
      finally { this.update(); }
      return;
    }
    // History must also be reachable when a life choice currently has keyboard focus.
    const historyShortcut = this.panels.byShortcut(event.code);
    if (historyShortcut?.id === 'log' && this.game.dialog && this.panels.canOpen('log')) {
      event.preventDefault();
      if (!event.repeat) this.openPanel('log');
      return;
    }
    // Let buttons retain their ordinary Enter/Space behavior.
    if (event.target instanceof HTMLElement && event.target.closest('button, input, textarea, select')) return;
    const shortcut = this.panels.byShortcut(event.code);
    if (shortcut) {
      if (this.panels.canOpen(shortcut.id)) {
        event.preventDefault();
        if (!event.repeat) this.openPanel(shortcut.id);
      }
      return;
    }
    const dir = DIRECTION_KEYS[event.code];
    if (this.game.inputLocked && (dir || RUN_KEYS.has(event.code) || BICYCLE_KEYS.has(event.code))) {
      event.preventDefault();
      return;
    }
    if (dir) {
      event.preventDefault();
      if (!event.repeat) {
        this.controls.press(event.code, dir);
        this.syncStickHold();
      }
    } else if (RUN_KEYS.has(event.code)) {
      this.controls.pressRun(event.code);
    } else if (ACTION_KEYS.has(event.code)) {
      event.preventDefault();
      if (!event.repeat) this.primaryAction();
    } else if (BICYCLE_KEYS.has(event.code)) {
      event.preventDefault();
      if (!event.repeat) {
        this.game.toggleBicycle();
        this.update();
      }
    }
  }

  private setTouch(enabled: boolean): void {
    this.clearInput();
    this.touch.classList.toggle('on', enabled);
    this.touch.setAttribute('aria-hidden', String(!enabled));
    this.touchToggle.setAttribute('aria-pressed', String(enabled));
  }

  private clearInput(): void {
    this.controls.clear();
    this.clearStick();
  }

  private clearStick(): void {
    for (const id of this.manualRunPointers) this.controls.release(`pointer-${id}`);
    this.manualRunPointers.clear();
    if (!this.stickPointers.size) { this.stickHold.clear(); return; }
    for (const id of this.stickPointers.keys()) this.controls.release(`pointer-${id}`);
    this.stickPointers.clear();
    this.stickHold.clear();
    this.drawStick();
  }

  private canHoldDirection(): boolean {
    return this.touch.classList.contains('on') && !this.game.inputLocked && !document.hidden && this.mode === 'explore' && !this.stage.classList.contains('life-choosing');
  }

  private activeStick(): StickSample | undefined {
    return [...this.stickPointers.values()].filter(sample => sample.direction !== null).at(-1);
  }

  private syncStickHold(direction = this.controls.state().dir): boolean {
    if (!this.canHoldDirection()) { this.stickHold.clear(); return false; }
    return this.stickHold.update(this.activeStick(), direction, this.game.riding, performance.now());
  }

  private drawStick(): void {
    if (!this.stick) return;
    const sample = this.activeStick();
    this.stick.style.setProperty('--stick-x', `${(sample?.x ?? 0) * 34}px`);
    this.stick.style.setProperty('--stick-y', `${(sample?.y ?? 0) * 34}px`);
  }

  private moveStick(event: PointerEvent, fallback?: Facing): void {
    if (!this.canHoldDirection()) return;
    const previous = this.stickPointers.get(event.pointerId);
    const rect = this.stick?.getBoundingClientRect();
    const vector = fallback === 'up' ? [0, -1] : fallback === 'down' ? [0, 1] :
      fallback === 'left' ? [-1, 0] : fallback === 'right' ? [1, 0] : [0, 0];
    const radius = rect ? rect.width / 3 : 1;
    const sample = rect && Number.isFinite(event.clientX) && Number.isFinite(event.clientY)
      ? sampleStick((event.clientX - rect.x - rect.width / 2) / radius,
        (event.clientY - rect.y - rect.height / 2) / radius, previous?.direction)
      : sampleStick(vector[0], vector[1], previous?.direction);
    if (previous && !previous.direction && sample.direction) this.stickPointers.delete(event.pointerId);
    this.stickPointers.set(event.pointerId, sample);
    const source = `pointer-${event.pointerId}`;
    if (sample.direction) this.controls.pressVector(source, sample.direction, sample.x, sample.y);
    else this.controls.release(source);
    this.syncStickHold();
    this.drawStick();
  }

  private bindStickTarget(target: HTMLElement, fallback?: Facing): void {
    target.addEventListener('pointerdown', event => {
      if (target === this.stick && event.target !== target) return;
      if (!this.canHoldDirection()) return;
      event.preventDefault();
      this.focusMap();
      target.setPointerCapture(event.pointerId);
      this.moveStick(event, fallback);
    });
    target.addEventListener('pointermove', event => {
      if (target === this.stick && event.target !== target) return;
      if (this.stickPointers.has(event.pointerId)) this.moveStick(event, fallback);
    });
    const release = (event: PointerEvent) => {
      if (target === this.stick && event.target !== target) return;
      const released = this.stickPointers.get(event.pointerId);
      if (!released) return;
      // Losing an older finger must not reset the hold of the current one.
      const cancelsActiveHold = event.type !== 'pointerup' && released === this.activeStick();
      this.stickPointers.delete(event.pointerId);
      this.controls.release(`pointer-${event.pointerId}`);
      if (cancelsActiveHold) this.stickHold.clear();
      this.syncStickHold();
      this.drawStick();
    };
    target.addEventListener('pointerup', release);
    target.addEventListener('pointercancel', release);
    target.addEventListener('lostpointercapture', release);
  }

  private bindTouch(): void {
    this.setTouch(matchMedia('(pointer: coarse)').matches);
    this.touchToggle.addEventListener('click', () => {
      if (this.panels.active || this.minimap?.isOpen || this.travel?.()?.isOpen) return;
      this.setTouch(!this.touch.classList.contains('on'));
      this.focusMap();
    });
    if (this.stick) this.bindStickTarget(this.stick);
    for (const button of this.touch.querySelectorAll<HTMLButtonElement>('button')) {
      const direction = button.dataset.dir as Facing | undefined;
      const bicycle = button.dataset.bike !== undefined;
      const run = button.dataset.run !== undefined;
      button.setAttribute('aria-label', direction ? TOUCH_LABELS[direction] : bicycle ? 'じてんしゃに のる・おりる' : run ? 'ダッシュ' : 'しらべる・はなす');
      if (direction) { this.bindStickTarget(button, direction); continue; }
      button.addEventListener('pointerdown', event => {
        if (this.panels.active || this.minimap?.isOpen || this.travel?.()?.isOpen || this.game.dialog) return;
        event.preventDefault();
        this.focusMap();
        button.setPointerCapture(event.pointerId);
        if (run) {
          this.manualRunPointers.add(event.pointerId);
          this.controls.pressRun(`pointer-${event.pointerId}`);
        } else if (bicycle) { this.game.toggleBicycle(); this.update(); }
        else this.primaryAction();
      });
      if (run) {
        const release = (event: PointerEvent) => {
          this.manualRunPointers.delete(event.pointerId);
          this.controls.release(`pointer-${event.pointerId}`);
        };
        button.addEventListener('pointerup', release);
        button.addEventListener('pointercancel', release);
        button.addEventListener('lostpointercapture', release);
      }
    }
  }
}
