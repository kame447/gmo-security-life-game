import type { C2D } from '../render/draw';
import './cutscene.css';

export interface CutsceneShot {
  caption: string;
  draw(context: C2D, progress: number): void;
}

export interface Cutscene {
  title: string;
  shotMs: number;
  shots: readonly CutsceneShot[];
  size?: { width: number; height: number };
}

export const CUTSCENE_WIDTH = 192;
export const CUTSCENE_HEIGHT = 112;
const FRAME_MS = 1000 / 24;
const SKIP_KEYS = new Set(['Escape', 'Enter', 'NumpadEnter', 'Space', 'KeyZ']);

/** The picture is a function of elapsed time. The caller owns the story or choice state. */
export function cutsceneFrame(elapsed: number, shotMs: number) {
  return { shot: Math.floor(elapsed / shotMs), progress: (elapsed % shotMs) / shotMs };
}

/**
 * Works inside a choice panel as well as a standalone story presentation.
 * 各コマは shotMs かけて動き、最後の絵で止まる。次のコマへは「つぎへ」（Enter / Space / Z）で進む
 * （試遊の指摘：卒業式や入社のコマ送りが速すぎて読めない）。Esc とスキップは最後まで飛ばす。
 */
export function playCutscene(container: HTMLElement, scene: Cutscene, onEnd: () => void,
  options: { skipLabel?: string; choiceId?: string; onShot?: (shot: number) => void } = {}): void {
  const view = document.createElement('section');
  view.className = 'pixel-cutscene';
  view.setAttribute('aria-label', scene.title);
  const title = document.createElement('h2');
  title.textContent = scene.title;
  const canvas = document.createElement('canvas');
  canvas.width = scene.size?.width ?? CUTSCENE_WIDTH;
  canvas.height = scene.size?.height ?? CUTSCENE_HEIGHT;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.setProperty('--cutscene-ratio', String(canvas.width / canvas.height));
  const ctx = canvas.getContext('2d');
  if (ctx) ctx.imageSmoothingEnabled = false;
  // Reserve the tallest caption at this viewport width before the first frame.
  // The invisible copies are excluded from the accessibility tree.
  const captions = document.createElement('div');
  captions.className = 'pixel-cutscene-captions';
  for (const shot of scene.shots) {
    const reserve = document.createElement('p');
    reserve.className = 'pixel-cutscene-caption-reserve';
    reserve.setAttribute('aria-hidden', 'true');
    reserve.textContent = shot.caption;
    captions.append(reserve);
  }
  const caption = document.createElement('p');
  caption.className = 'pixel-cutscene-caption';
  caption.setAttribute('aria-live', 'polite');
  const counter = document.createElement('span');
  counter.className = 'pixel-cutscene-counter';
  const actions = document.createElement('div');
  actions.className = 'pixel-cutscene-actions';
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.dataset.cutsceneSkip = '';
  skip.className = 'pixel-cutscene-skip';
  skip.textContent = options.skipLabel ?? '映像をスキップ';
  if (options.choiceId) skip.dataset.choiceId = options.choiceId;
  const next = document.createElement('button');
  next.type = 'button';
  next.dataset.cutsceneNext = '';
  next.className = 'pixel-cutscene-next';
  actions.append(skip, next);
  captions.append(caption);
  view.append(title, canvas, captions, counter, actions);
  container.replaceChildren(view);

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let shotStarted = performance.now();
  let shot = -1;
  let frame = 0;
  let lastDraw = -FRAME_MS;
  let finished = false;
  function finish() {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(frame);
    if (view.isConnected) onEnd();
  }
  function show(index: number) {
    const current = scene.shots[index];
    if (!current) { finish(); return; }
    shot = index;
    shotStarted = performance.now();
    lastDraw = -FRAME_MS;
    view.dataset.shot = String(index);
    caption.textContent = current.caption;
    counter.textContent = `${index + 1} / ${scene.shots.length}`;
    const last = index === scene.shots.length - 1;
    next.textContent = last ? 'とじる' : 'つぎへ ▶';
    if (last && options.choiceId) next.dataset.choiceId = options.choiceId; else delete next.dataset.choiceId;
    options.onShot?.(index);
    cancelAnimationFrame(frame);
    draw(0);
  }
  function draw(elapsed: number) {
    const current = scene.shots[shot];
    if (!current) return;
    const progress = reduceMotion ? 0.65 : Math.min(1, elapsed / scene.shotMs);
    if (ctx && elapsed - lastDraw >= FRAME_MS) {
      current.draw(ctx, progress);
      lastDraw = elapsed;
    }
    // Hold the final picture of the shot until the player moves on.
    if (reduceMotion || progress >= 1) return;
    frame = requestAnimationFrame(now => {
      if (view.isConnected) draw(Math.max(0, now - shotStarted));
    });
  }
  const advance = () => { if (!finished) show(shot + 1); };
  skip.addEventListener('click', finish);
  next.addEventListener('click', advance);
  // The rest of the game must not also consume the key that moves a clip on.
  view.addEventListener('keydown', event => {
    if (event.code === 'Tab') {
      event.preventDefault();
      (document.activeElement === next ? skip : next).focus({ preventScroll: true });
      return;
    }
    if (!SKIP_KEYS.has(event.code)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    if (event.code === 'Escape') finish();
    else if (event.target instanceof HTMLButtonElement) event.target.click();
    else advance();
  });
  show(0);
  next.focus({ preventScroll: true });
}

export class CutscenePanel {
  private readonly root = document.createElement('div');

  constructor(stage: HTMLElement, private readonly onClose: () => void) {
    this.root.id = 'story-cutscene';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    stage.append(this.root);
  }

  get isOpen(): boolean { return !this.root.hidden; }

  open(id: string, scene: Cutscene): void {
    this.root.dataset.scene = id;
    this.root.setAttribute('aria-label', scene.title);
    this.root.hidden = false;
    playCutscene(this.root, scene, () => {
      this.root.hidden = true;
      this.root.replaceChildren();
      this.onClose();
    });
  }

  handleKey(event: KeyboardEvent): void {
    event.preventDefault();
    if (event.repeat || !SKIP_KEYS.has(event.code)) return;
    const target = event.code === 'Escape' ? '[data-cutscene-skip]' : '[data-cutscene-next]';
    this.root.querySelector<HTMLButtonElement>(target)?.click();
  }
}
