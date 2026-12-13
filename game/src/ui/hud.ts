/** 画面上の文字表示：現在地・会話欄・操作ヒント・一時的なお知らせ。毎フレーム状態を確認し、変化した表示だけ書き換える。 */
import { pxToTile } from '../core/coords';
import type { Game } from '../session/game';
import { districtAt } from '../world';
import { dialogLineSource } from '../events/dialog';
import { $ } from './dom';
import { personalize } from '../core/player-name';

const TOAST_MS = 2400;
const MOBILE_QUERY = '(max-width: 640px)'; // index.html のスマホ幅 @media と同じ
const IDLE_HINT = 'やじるし / WASD：あるく　Shift：はしる　Z / Space / Enter：しらべる';
const RIDING_HINT = 'やじるし / WASD：こぐ　Shift：かそく　B：おりる　Z / Space / Enter：しらべる';

/** スマホで会話中に、吹き出しの外（マップ）をタップしたら次へ進める条件。選択肢・パネル・モーダルの表示中は進めない。 */
export function advancesDialogOnMapTap(pointerType: string, dialogHidden: boolean, stage: { contains(name: string): boolean }): boolean {
  return pointerType === 'touch' && !dialogHidden && !stage.contains('life-choosing') && !stage.contains('modal-open');
}

export class Hud {
  private readonly location = $<HTMLElement>('#hud');
  private readonly hint = $<HTMLElement>('#hint');
  private readonly toast = $<HTMLElement>('#toast');
  private readonly dialog = $<HTMLElement>('#dialog');
  private readonly speaker = $<HTMLElement>('.who', this.dialog);
  private readonly line = $<HTMLElement>('.text', this.dialog);
  private toastUntil = 0;

  constructor(private readonly game: Game, onDialogClick: () => void,
    /** 場所名を場面に合わせて言い換える（中学の教室の学年など）。 */
    private readonly areaName: (areaId: string, name: string) => string = (_id, name) => name) {
    this.dialog.setAttribute('role', 'button');
    this.dialog.setAttribute('aria-label', 'はなしをすすめる');
    $<HTMLElement>('.next', this.dialog).innerHTML =
      '<span class="choice-key-help">▼ Z / Space</span><span class="choice-touch-help">タップして進む ▼</span>';
    const dialogPointers = new Set<number>();
    const insideDialog = (x: number, y: number) => {
      const rect = this.dialog.getBoundingClientRect();
      return x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;
    };
    let touchStartedInside = false;
    this.dialog.addEventListener('pointerdown', event => {
      if (!this.dialog.hidden && insideDialog(event.clientX, event.clientY)) dialogPointers.add(event.pointerId);
    });
    this.dialog.addEventListener('pointercancel', event => dialogPointers.delete(event.pointerId));
    // Touch targeting can prefer a nearby clickable element even when the finger is outside it.
    document.addEventListener('touchstart', event => {
      touchStartedInside = !this.dialog.hidden && [...event.changedTouches].some(touch => insideDialog(touch.clientX, touch.clientY));
    }, { passive: true, capture: true });
    this.dialog.addEventListener('click', event => {
      // A touch on A can hide that button and retarget its click to the newly opened dialog.
      const pointer = event instanceof PointerEvent ? event : undefined;
      const startedHere = pointer ? dialogPointers.delete(pointer.pointerId) : dialogPointers.size > 0;
      dialogPointers.clear();
      if (event.detail === 0 || (startedHere && (pointer?.pointerType !== 'touch' || touchStartedInside))) onDialogClick();
    });
    // 吹き出しの外（マップ）のタップでも会話を進める。ボタン・操作パッド・パネルは別要素なので影響しない。
    const stage = $<HTMLElement>('#stage'), view = $<HTMLElement>('#view');
    // マップ（canvas）か、その周りの余白（#stage 自体）だけを対象にする。ボタン・パネル・操作パッドは別要素なので含まれない。
    const onBackdrop = (event: Event) => event.target === view || event.target === stage;
    // Aボタンで会話が始まった直後のクリックを拾わないよう、会話が出ている間に始まったタップだけを数える。
    const mapPointers = new Set<number>();
    stage.addEventListener('pointerdown', event => {
      if (onBackdrop(event) && advancesDialogOnMapTap(event.pointerType, this.dialog.hidden, stage.classList)) mapPointers.add(event.pointerId);
    });
    stage.addEventListener('pointercancel', event => mapPointers.delete(event.pointerId));
    stage.addEventListener('click', event => {
      if (!onBackdrop(event)) return;
      const pointer = event instanceof PointerEvent ? event : undefined;
      const startedHere = !!pointer && mapPointers.delete(pointer.pointerId);
      mapPointers.clear();
      if (startedHere && advancesDialogOnMapTap(pointer.pointerType, this.dialog.hidden, stage.classList)) onDialogClick();
    });
    this.location.setAttribute('aria-live', 'polite');
    this.toast.setAttribute('role', 'status');
  }

  showToast(text: string): void {
    this.toast.textContent = text;
    this.toast.hidden = false;
    this.toastUntil = performance.now() + TOAST_MS;
    this.placeToast();
  }

  update(now: number): void {
    const game = this.game;
    const district = districtAt(game.area, pxToTile(game.player.x), pxToTile(game.player.y - 4));
    const location = [this.areaName(game.area.def.id, game.area.def.name), district?.name].filter(Boolean).join(' / ');
    if (this.location.textContent !== location) this.location.textContent = location;
    if (this.dialog.hidden !== !game.dialog) this.dialog.hidden = !game.dialog;
    if (game.dialog) {
      const source = dialogLineSource(game.dialog);
      const speaker = personalize(source.speaker);
      const line = personalize(game.dialog.lines[game.dialog.index] ?? '');
      if (this.dialog.dataset.voice !== source.voice) this.dialog.dataset.voice = source.voice;
      if (this.speaker.textContent !== speaker) this.speaker.textContent = speaker;
      if (this.line.textContent !== line) this.line.textContent = line;
    }
    const target = game.facingInteraction();
    if (this.hint.hidden !== !!game.dialog) this.hint.hidden = !!game.dialog;
    const idle = game.riding ? RIDING_HINT : game.area.def.kind === 'outdoor' && game.canRide ? `${IDLE_HINT}　B：じてんしゃ` : IDLE_HINT;
    const hint = target ? `${game.actorName(target)}　Z / Space / Enter：しらべる・はなす` : idle;
    if (this.hint.textContent !== hint) this.hint.textContent = hint;
    if (now >= this.toastUntil && !this.toast.hidden) this.toast.hidden = true;
    if (!this.toast.hidden) this.placeToast();
  }

  /** スマホ幅では上部の案内・メニュー・ミニマップの高さが場面で変わるので、その一番下の少し下に出す。PC 幅は CSS の位置のまま。 */
  private placeToast(): void {
    if (!window.matchMedia(MOBILE_QUERY).matches) { if (this.toast.style.top) this.toast.style.top = ''; return; }
    let bottom = 0;
    for (const el of document.querySelectorAll<HTMLElement>('#hud, #menu, #story-hud, #minimap-button')) {
      if (el.hidden || getComputedStyle(el).visibility === 'hidden') continue;
      bottom = Math.max(bottom, el.getBoundingClientRect().bottom);
    }
    const top = `${Math.round(bottom + 6)}px`;
    if (this.toast.style.top !== top) this.toast.style.top = top;
  }
}
