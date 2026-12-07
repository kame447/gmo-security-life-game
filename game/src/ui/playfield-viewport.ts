const HUD_GAP = 8;

export function playfieldSize(width: number, height: number, indoor: boolean, hotbarTop: number) {
  const fullHeight = Math.max(1, Math.round(height));
  return {
    width: Math.max(1, Math.round(width)),
    height: indoor ? Math.min(fullHeight, Math.max(1, Math.floor(hotbarTop - HUD_GAP))) : fullHeight,
  };
}

/** Portrait touch exploration keeps signs readable; indoors it also clears the HUD and controls. */
export function portraitIndoorLayout(width: number, height: number, indoor: boolean, touch: boolean,
  hotbarTop: number, headerBottom: number, controlsTop: number, wideScene = false) {
  const base = playfieldSize(width, height, indoor, hotbarTop);
  if (wideScene || !touch || width > 640 || width >= height) return { ...base, top: 0, tilesAcross: 26 };
  if (!indoor) return { ...base, top: 0, tilesAcross: 16 };
  const top = Math.max(0, Math.ceil(headerBottom + HUD_GAP));
  const bottom = Math.min(base.height, Math.floor(controlsTop - HUD_GAP));
  const available = bottom - top;
  // Do not leave an unusably short camera during an unusually short browser viewport.
  if (available < 112) return { ...base, top: 0, tilesAcross: 16 };
  return { width: base.width, height: available, top, tilesAcross: width <= 340 ? 14 : 12 };
}

/** Keep the indoor exit above the inventory, and enlarge the portrait touch camera. */
export class PlayfieldViewport {
  private dirty = true;
  private indoor?: boolean;
  private wideScene = false;
  private density = 0;
  private size = '';

  constructor(private readonly stage: HTMLElement, private readonly hotbar: HTMLElement,
    private readonly resize: (width: number, height: number, density: number, tilesAcross: number, top: number) => void) {
    const invalidate = () => { this.dirty = true; };
    window.addEventListener('resize', invalidate);
    const observer = new ResizeObserver(invalidate);
    observer.observe(hotbar);
    for (const el of stage.querySelectorAll('#hud, #menu, #story-hud, #minimap-button, #touch-stick, #touch button')) observer.observe(el);
    new MutationObserver(invalidate).observe(hotbar, { childList: true, subtree: true });
    const touch = stage.querySelector('#touch');
    if (touch) new MutationObserver(invalidate).observe(touch, { attributes: true, attributeFilter: ['class'] });
    document.fonts.ready.then(invalidate);
  }

  update(indoor: boolean, wideScene = false): void {
    const density = window.devicePixelRatio || 1;
    if (this.indoor !== indoor || this.wideScene !== wideScene || this.density !== density) this.dirty = true;
    if (!this.dirty) return;
    this.dirty = false;
    this.indoor = indoor;
    this.wideScene = wideScene;
    this.density = density;
    this.stage.classList.toggle('indoor-playfield', indoor);
    const width = window.innerWidth, height = window.innerHeight;
    const touch = this.stage.querySelector('#touch')?.classList.contains('on') ?? false;
    const portrait = !wideScene && indoor && touch && width <= 640 && width < height;
    const stageTop = this.stage.getBoundingClientRect().top;
    const rects = (selector: string) => [...this.stage.querySelectorAll(selector)]
      .map(el => el.getBoundingClientRect()).filter(rect => rect.width > 0 && rect.height > 0);
    const headerBottom = portrait ? Math.max(0, ...rects('#hud, #menu, #story-hud, #minimap-button')
      .map(rect => rect.bottom - stageTop)) : 0;
    const controlsTop = portrait ? Math.min(height, ...rects('#touch-stick, #touch button:not([hidden])')
      .map(rect => rect.top - stageTop)) : height;
    const size = portraitIndoorLayout(width, height, indoor, touch,
      indoor ? this.hotbarTop() : height, headerBottom, controlsTop, wideScene);
    const key = JSON.stringify([size, density]);
    if (key === this.size) return;
    this.size = key;
    this.resize(size.width, size.height, density, size.tilesAcross, size.top);
  }

  private hotbarTop(): number {
    // 会話・バッグで隠れている間も同じ寸法を確保し、開閉でカメラを動かさない。
    const sample = this.hotbar.cloneNode(true) as HTMLElement;
    sample.hidden = false;
    sample.style.visibility = 'hidden';
    sample.style.pointerEvents = 'none';
    const label = sample.querySelector<HTMLElement>('.bag-hud-label');
    if (label) {
      label.hidden = false;
      if (!label.textContent) label.textContent = '\u00a0';
    }
    this.stage.append(sample);
    try { return sample.getBoundingClientRect().top - this.stage.getBoundingClientRect().top; }
    finally { sample.remove(); }
  }
}
