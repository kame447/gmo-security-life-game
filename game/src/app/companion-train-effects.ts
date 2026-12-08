import type { Renderer } from '../render/renderer';
import './companion-train-effects.css';

interface Location { areaId: string; x: number; y: number }

/** Short, non-blocking effects, anchored to the companion in the current camera. */
export class CompanionTrainEffects {
  private readonly root = document.createElement('div');
  private readonly label = document.createElement('div');
  private readonly sparks = document.createElement('div');
  private active?: { kind: 'shout' | 'warp'; position: Location; until: number };

  constructor(private readonly stage: HTMLElement, private readonly canvas: HTMLCanvasElement) {
    this.root.id = 'companion-train-effect';
    this.root.hidden = true;
    this.label.className = 'companion-train-label';
    this.label.setAttribute('role', 'status');
    this.sparks.className = 'companion-warp-sparks';
    this.sparks.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 8; i++) {
      const spark = document.createElement('i');
      const angle = i * Math.PI / 4;
      spark.style.setProperty('--dx', Math.round(Math.cos(angle) * 58) + 'px');
      spark.style.setProperty('--dy', Math.round(Math.sin(angle) * 37) + 'px');
      this.sparks.append(spark);
    }
    this.root.append(this.label, this.sparks);
    stage.append(this.root);
  }

  shout(line: string, position: Location): void {
    this.show('shout', position, line, 3500);
  }

  warp(position: Location): void {
    this.show('warp', position, 'ワープ！', 1050);
  }

  clear(): void {
    this.active = undefined;
    this.root.hidden = true;
    this.root.removeAttribute('data-effect');
  }

  private show(kind: 'shout' | 'warp', position: Location, text: string, duration: number): void {
    this.clear();
    this.label.textContent = text;
    this.active = { kind, position, until: performance.now() + duration };
    this.root.dataset.effect = kind;
    // Start hidden until the current camera's projection is available.
  }

  update(now: number, areaId: string, renderer: Pick<Renderer, 'areaToScreen'>): void {
    const active = this.active;
    if (!active) return;
    if (now >= active.until || active.position.areaId !== areaId) { this.clear(); return; }
    const p = renderer.areaToScreen(active.position.x, active.position.y, active.kind === 'shout' ? 34 : 8);
    const canvas = this.canvas.getBoundingClientRect(), stage = this.stage.getBoundingClientRect();
    const x = canvas.left - stage.left + p.x, y = canvas.top - stage.top + p.y;
    // Keep the shout readable even if the train camera moves away from the companion.
    this.root.hidden = false;
    const margin = Math.min(this.root.offsetWidth / 2 + 12, stage.width / 2);
    const top = Math.min(stage.height - 8, Math.max(92, this.root.offsetHeight + 8));
    this.root.style.left = Math.round(active.kind === 'shout' ? Math.max(margin, Math.min(stage.width - margin, x)) : x) + 'px';
    this.root.style.top = Math.round(active.kind === 'shout' ? Math.max(top, Math.min(stage.height - 36, y)) : y) + 'px';
  }
}
