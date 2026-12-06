import type { C2D } from '../render/draw';
import './cutscene.css';

export interface CutsceneShot {
  caption: string;
  durationMs?: number;
  draw(context: C2D, progress: number): void;
}

export interface Cutscene {
  title: string;
  shotMs: number;
  shots: readonly CutsceneShot[];
  size?: { width: number; height: number };
}

export const STORY_SHOT_MS = 2000;
export const CUTSCENE_WIDTH = 192;
export const CUTSCENE_HEIGHT = 112;
const FRAME_MS = 1000 / 24;
const SKIP_KEYS = new Set(['Escape', 'Enter', 'NumpadEnter', 'Space', 'KeyZ']);

/** The picture is a function of elapsed time. The caller owns the story or choice state. */
export function cutsceneFrame(elapsed: number, shotMs: number) {
  return { shot: Math.floor(elapsed / shotMs), progress: (elapsed % shotMs) / shotMs };
}

export function cutsceneDurations(scene: Cutscene): number[] {
  return scene.shots.map(shot => shot.durationMs ?? scene.shotMs);
}

export function timedCutsceneFrame(elapsed: number, durations: readonly number[]) {
  let remaining = Math.max(0, elapsed);
  for (let shot = 0; shot < durations.length; shot++) {
    if (remaining < durations[shot]) return { shot, progress: remaining / durations[shot] };
    remaining -= durations[shot];
  }
  return { shot: durations.length, progress: 0 };
}

/** Works inside a choice panel as well as a standalone story presentation. */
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
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.dataset.cutsceneSkip = '';
  skip.textContent = options.skipLabel ?? '映像をスキップ';
  if (options.choiceId) skip.dataset.choiceId = options.choiceId;
  captions.append(caption);
  view.append(title, canvas, captions, skip);
  container.replaceChildren(view);

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const durations = cutsceneDurations(scene);
  const started = performance.now();
  let frame = 0;
  let previousShot = -1;
  let lastDraw = -FRAME_MS;
  let finished = false;
  function finish() {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(frame);
    if (view.isConnected) onEnd();
  }
  function draw(elapsed: number) {
    const { shot, progress } = timedCutsceneFrame(elapsed, durations);
    const current = scene.shots[shot];
    if (!current) { finish(); return; }
    const changed = shot !== previousShot;
    if (changed) {
      previousShot = shot;
      view.dataset.shot = String(shot);
      caption.textContent = current.caption;
      options.onShot?.(shot);
    }
    if (ctx && (changed || (!reduceMotion && elapsed - lastDraw >= FRAME_MS))) {
      current.draw(ctx, reduceMotion ? 0.65 : progress);
      lastDraw = elapsed;
    }
    frame = requestAnimationFrame(now => {
      if (view.isConnected) draw(Math.max(0, now - started));
    });
  }
  skip.addEventListener('click', finish);
  // The rest of the game must not also consume the key that skips a clip.
  view.addEventListener('keydown', event => {
    if (event.code === 'Tab') {
      event.preventDefault();
      skip.focus({ preventScroll: true });
      return;
    }
    if (!SKIP_KEYS.has(event.code)) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) finish();
  });
  skip.focus({ preventScroll: true });
  draw(0);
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
    if (!event.repeat && SKIP_KEYS.has(event.code)) {
      this.root.querySelector<HTMLButtonElement>('[data-cutscene-skip]')?.click();
    }
  }
}
