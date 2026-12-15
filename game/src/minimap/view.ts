import type { Game } from '../session/game';
import type { AreaRuntime } from '../world';
import { AreaMapCache, fitProjection, localProjection, playerMapAngle, playerMapPoint, projectPoint, type AreaMap, type MapProjection } from './model';
import { drawGoalMark, layoutGoalMarks, type GoalLocation, type MinimapGoals } from './goals';
import { resolveGoalLocations } from './targets';
import { namedFriendName } from '../world/named-friends';
import { officeCurrentFloor } from '../world/office-tower';
import { drawFacilityIcon, layoutFacilityIcons, layoutFacilityLabels } from './markers';
import './minimap.css';

interface FriendPoint { id: string; name: string; x: number; y: number }

function friendPoints(game: Game, area: AreaRuntime, known: (name: string) => boolean): FriendPoint[] {
  const points = area.interactions.flatMap(actor => {
    const name = namedFriendName(actor);
    return name && known(name) && game.actorName(actor) === name
      ? [{ id: actor.id, name, x: actor.x + (actor.w ?? 1) / 2, y: actor.y + (actor.h ?? 1) / 2 }] : [];
  });
  // From the town map, show the school entrance leading to Aoi, rather
  // than pretending she is standing outside the building.
  if (area.def.id === 'town-main' && known('アオイ')) {
    const id = 'aoi-school';
    const route = resolveGoalLocations(game.world, area, [], {
      pending: [id], done: [], targets: [{ id, eventKey: 'school.classmate' }],
    }).find(point => point.id === id);
    if (route) points.push({ ...route, name: 'アオイ（教室）' });
  }
  return points;
}

/** The canvases display only data from the current runtime area; no separate map is stored. */
export class Minimap {
  readonly button: HTMLButtonElement;
  private readonly stage = document.querySelector<HTMLElement>('#stage')!;
  private readonly overlay: HTMLElement;
  private readonly mini: HTMLCanvasElement;
  private readonly floorLabel = document.createElement('span');
  private readonly full: HTMLCanvasElement;
  private readonly closeButton: HTMLButtonElement;
  private readonly cache: AreaMapCache;
  private readonly images = new WeakMap<AreaRuntime, HTMLCanvasElement>();
  private currentArea?: AreaRuntime;
  private map?: AreaMap;
  private image?: HTMLCanvasElement;
  private lastFrame = '';
  private knownFriends = '';
  private friends: FriendPoint[] = [];
  private opened = false;

  constructor(
    private readonly game: Game,
    private readonly canOpen: () => boolean,
    private readonly onOpen: () => void,
    private readonly onClose: () => void,
    /** 目的地の印（お使いの行き先など）。無ければ印を出さない。 */
    private readonly goals: () => MinimapGoals | undefined = () => undefined,
    private readonly knownFriendName: (name: string) => boolean = () => true,
  ) {
    this.cache = new AreaMapCache(game.world.facilities);
    this.button = document.createElement('button');
    this.button.id = 'minimap-button';
    this.button.type = 'button';
    this.button.setAttribute('aria-label', '周辺地図を開く（北が上）');
    this.button.title = '北が上の平面図';
    this.button.setAttribute('aria-haspopup', 'dialog');
    this.button.setAttribute('aria-expanded', 'false');
    this.mini = document.createElement('canvas');
    this.mini.width = 192;
    this.mini.height = 128;
    this.mini.setAttribute('aria-hidden', 'true');
    this.button.append(this.mini);
    this.floorLabel.className = 'minimap-floor';
    this.floorLabel.hidden = true;
    this.button.append(this.floorLabel);
    this.button.addEventListener('click', () => this.open());
    this.stage.append(this.button);

    this.overlay = document.createElement('div');
    this.overlay.id = 'full-map-overlay';
    this.overlay.hidden = true;
    this.overlay.innerHTML = `<section class="full-map-panel" role="dialog" aria-modal="true" aria-labelledby="full-map-title">
      <header><h2 id="full-map-title"></h2><button id="full-map-close" type="button" aria-label="全体地図を閉じる">×</button></header>
      <canvas id="full-map-canvas" width="960" height="600" role="img"></canvas>
    </section>`;
    this.stage.append(this.overlay);
    this.full = this.overlay.querySelector<HTMLCanvasElement>('#full-map-canvas')!;
    this.closeButton = this.overlay.querySelector<HTMLButtonElement>('#full-map-close')!;
    this.closeButton.addEventListener('click', () => this.close());
    this.overlay.addEventListener('click', event => { if (event.target === this.overlay) this.close(); });
    new ResizeObserver(() => { if (this.opened) { this.lastFrame = ''; this.update(); } }).observe(this.full);
  }

  get isOpen(): boolean { return this.opened; }

  open(): void {
    if (this.opened || !this.canOpen()) return;
    this.opened = true;
    this.onOpen();
    this.overlay.hidden = false;
    this.stage.classList.add('map-open');
    this.button.setAttribute('aria-expanded', 'true');
    this.lastFrame = '';
    this.update();
    this.closeButton.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.opened) return;
    this.opened = false;
    this.overlay.hidden = true;
    this.stage.classList.remove('map-open');
    this.button.setAttribute('aria-expanded', 'false');
    this.lastFrame = '';
    this.onClose();
    this.update();
  }

  handleKey(event: KeyboardEvent): void {
    if (!this.opened) return;
    if (event.code === 'Escape') { event.preventDefault(); this.close(); }
    else if (event.code === 'Tab') { event.preventDefault(); this.closeButton.focus(); }
    else if (!['Enter', 'Space'].includes(event.code) || event.target !== this.closeButton) event.preventDefault();
  }

  update(): void {
    const area = this.game.area;
    const floor = officeCurrentFloor(area.def.id);
    const floorHidden = floor === undefined;
    const floorText = floorHidden ? '' : `${floor}F`;
    if (this.floorLabel.hidden !== floorHidden) this.floorLabel.hidden = floorHidden;
    if (this.floorLabel.textContent !== floorText) this.floorLabel.textContent = floorText;
    const known = ['ハル', 'アオイ'].filter(this.knownFriendName);
    const knownFriends = known.join(',');
    if (area !== this.currentArea || knownFriends !== this.knownFriends) {
      this.friends = friendPoints(this.game, area, name => known.includes(name));
      this.knownFriends = knownFriends;
      this.lastFrame = '';
    }
    if (area !== this.currentArea) {
      this.currentArea = area;
      this.map = this.cache.get(area);
      this.image = this.raster(area, this.map);
      this.button.dataset.areaId = this.map.areaId;
      this.full.dataset.areaId = this.map.areaId;
      this.button.setAttribute('aria-label', `${area.def.name}の周辺地図を開く（北が上）`);
      this.full.setAttribute('aria-label', `${area.def.name}の全体地図と現在地。北が上の平面図。${this.map.markers.map(marker => marker.name).join('、')}`);
      this.full.dataset.markerCount = String(this.map.markers.length);
      this.overlay.querySelector<HTMLElement>('#full-map-title')!.textContent = `${area.def.name}（北が上）`;
      this.lastFrame = '';
    }
    const disabled = this.opened || !this.canOpen();
    if (this.button.disabled !== disabled) this.button.disabled = disabled;
    if (this.opened) {
      // One logical canvas pixel per CSS pixel keeps Japanese labels readable on phones.
      const width = Math.max(1, Math.floor(this.full.clientWidth));
      const height = Math.max(1, Math.min(window.innerHeight - 130, width < 600 ? 470 : Math.floor(width * .625)));
      if (this.full.width !== width || this.full.height !== height) {
        this.full.width = width; this.full.height = height;
        this.full.style.height = `${height}px`;
        this.lastFrame = '';
      }
    }
    const player = this.game.player;
    const angle = playerMapAngle(player.facing, this.game.facingVector);
    const goals = this.goals();
    const locations = resolveGoalLocations(this.game.world, area, this.map!.markers, goals);
    const targets = locations.map(point => `${point.id},${point.x},${point.y}`).join(';');
    const frame = `${player.areaId}:${player.x}:${player.y}:${angle}:${this.opened}:${goals?.pending.join(',')}:${goals?.done.join(',')}:${targets}`;
    if (frame === this.lastFrame) return;
    this.lastFrame = frame;
    const position = playerMapPoint(player);
    const canvas = this.opened ? this.full : this.mini;
    const projection = this.opened
      ? fitProjection(this.map!.width, this.map!.height, canvas.width, canvas.height, 18)
      : localProjection(this.map!.width, this.map!.height, canvas.width, canvas.height, position);
    this.draw(canvas, projection, position.x, position.y, angle, locations, goals);
  }

  private raster(area: AreaRuntime, map: AreaMap): HTMLCanvasElement {
    const existing = this.images.get(area);
    if (existing) return existing;
    const image = document.createElement('canvas');
    image.width = map.width;
    image.height = map.height;
    const context = image.getContext('2d')!;
    const pixels = context.createImageData(map.width, map.height);
    for (let i = 0; i < map.cells.length; i++) {
      const color = Number.parseInt(map.colors[i].slice(1), 16);
      const offset = i * 4;
      pixels.data[offset] = color >> 16; pixels.data[offset + 1] = (color >> 8) & 255; pixels.data[offset + 2] = color & 255; pixels.data[offset + 3] = 255;
    }
    context.putImageData(pixels, 0, 0);
    this.images.set(area, image);
    return image;
  }

  private draw(canvas: HTMLCanvasElement, projection: MapProjection, x: number, y: number, angle: number, locations: readonly GoalLocation[], goals?: MinimapGoals): void {
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#243034';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingEnabled = false;
    context.drawImage(this.image!, projection.left, projection.top,
      this.map!.width * projection.scale, this.map!.height * projection.scale);
    const point = projectPoint(projection, { x, y });
    // Provisional: larger local pictograms remain legible after the mini canvas is scaled down.
    const iconPixel = this.opened ? (projection.scale >= 4 ? 2 : 1) : 2;
    const radius = this.opened && canvas.width >= 600 ? 15 : 8;
    const icons = layoutFacilityIcons(this.map!.markers, projection, canvas.width, canvas.height, point, iconPixel, radius);
    canvas.dataset.visibleMarkerCount = String(icons.length);
    if (this.opened) {
      context.font = 'bold 13px sans-serif';
      context.textBaseline = 'middle';
      const labels = layoutFacilityLabels(this.map!.markers, projection, canvas.width, canvas.height, text => context.measureText(text).width, point,
        { mapWidth: this.map!.width, mapHeight: this.map!.height, iconPixel, playerRadius: radius, icons });
      this.full.dataset.labelCount = String(labels.length);
      for (const label of labels) {
        context.beginPath(); context.moveTo(label.start.x, label.start.y); context.lineTo(label.end.x, label.end.y);
        context.strokeStyle = '#fff9e9'; context.lineWidth = 3; context.stroke();
        context.strokeStyle = '#243034'; context.lineWidth = 1; context.stroke();
      }
      for (const label of labels) {
        context.fillStyle = '#fff9e9'; context.fillRect(label.x, label.y, label.width, label.height);
        context.strokeStyle = '#243034'; context.lineWidth = 1; context.strokeRect(label.x, label.y, label.width, label.height);
        context.fillStyle = '#243034'; context.fillText(label.marker.name, label.x + 6, label.y + label.height / 2);
      }
    }
    for (const icon of icons) drawFacilityIcon(context, icon.marker, icon.anchor, iconPixel);
    const goalRadius = this.opened ? 14 : 11;
    const marks = layoutGoalMarks(locations, goals, projection, canvas.width, canvas.height, goalRadius + 4);
    for (const mark of marks) drawGoalMark(context, mark, goalRadius);
    for (const friend of this.friends) {
      const p = projectPoint(projection, friend);
      if (p.x < 3 || p.x > canvas.width - 3 || p.y < 3 || p.y > canvas.height - 3) continue;
      context.save();
      context.beginPath(); context.arc(p.x, p.y, this.opened ? 5 : 3, 0, Math.PI * 2);
      context.fillStyle = '#528ba8'; context.strokeStyle = '#fff9e9'; context.lineWidth = 2;
      context.fill(); context.stroke();
      if (this.opened) {
        context.font = '600 12px sans-serif'; context.textBaseline = 'middle';
        const w = Math.ceil(context.measureText(friend.name).width) + 10;
        const x = Math.max(2, Math.min(canvas.width - w - 2, p.x + 8));
        const y = Math.max(2, Math.min(canvas.height - 20, p.y + 8));
        context.fillStyle = '#fff9e9'; context.fillRect(x, y, w, 18);
        context.strokeStyle = '#528ba8'; context.lineWidth = 1; context.strokeRect(x, y, w, 18);
        context.fillStyle = '#243034'; context.fillText(friend.name, x + 5, y + 9);
      }
      context.restore();
    }
    canvas.dataset.namedFriends = JSON.stringify(this.friends);
    canvas.dataset.goalLocations = JSON.stringify(locations);
    canvas.dataset.goalPending = marks.filter(m => m.state === 'pending').map(m => m.id).join(' ');
    canvas.dataset.goalDone = marks.filter(m => m.state === 'done').map(m => m.id).join(' ');
    context.save();
    context.translate(point.x, point.y);
    context.rotate(angle);
    context.beginPath();
    context.moveTo(0, -radius);
    context.lineTo(radius * .75, radius * .75);
    context.lineTo(0, radius * .42);
    context.lineTo(-radius * .75, radius * .75);
    context.closePath();
    context.fillStyle = '#fff4ba';
    context.strokeStyle = '#243034';
    context.lineWidth = this.opened ? 4 : 3;
    context.lineJoin = 'round';
    context.fill();
    context.stroke();
    context.restore();
  }
}
