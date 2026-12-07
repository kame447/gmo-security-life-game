/**
 * ゲームの1セッション。マップ探索・会話・主人公の外見・保存を組み合わせ、
 * 入力（update/action）を各担当へ振り分ける（DOM 非依存）。
 */
import { normalizeAppearance, type PlayerAppearance } from '../core/appearance';
import { DIR, pxToTile } from '../core/coords';
import type { InteractionDef, MapEvent, MapEventSink, PortalDef, SpawnPoint } from '../core/types';
import { DialogController, type DialogReply, type DialogState } from '../events/dialog';
import { canStand, MapExplorer, positionAt, type InputState, type PlayerPosition } from '../map/explorer';
import { PHONE_INITIAL_OWNED } from '../phone/config';
import { PHONE_BUDGET_PROTOTYPE, type PhoneBudgetConfig } from '../phone/budget-config';
import type { PhoneUsageContext } from '../phone/budget';
import { PHONE_CONTENT } from '../phone/content';
import { PhoneModel } from '../phone/model';
import type { WebPage } from '../phone/web/types';
import { createSave, parseSave, type SaveData } from '../state/save';
import type { AreaRuntime, World } from '../world';
import { interactionDisplayName } from '../world/named-friends';
import { PlayerAssets } from '../state/assets';
import { AmbientLife } from '../world/ambient-life';

export class Game {
  readonly world: World;
  appearance: PlayerAppearance;
  readonly assets: PlayerAssets;
  readonly phone: PhoneModel;
  private readonly phoneDataConfig: Readonly<PhoneBudgetConfig>;
  private readonly explorer: MapExplorer;
  private ambientArea?: AreaRuntime;
  private ambient?: AmbientLife;
  private readonly dialogs = new DialogController();
  private seatExit?: PlayerPosition;
  private scriptedInputLocked = false;
  private readonly sink?: MapEventSink;
  private readonly listeners = new Set<(e: MapEvent) => void>();
  /** New-game and reset position. Defaults to the world start; the story starts in the upstairs bedroom. */
  private readonly start: Readonly<SpawnPoint>;
  private readonly rideAllowed: () => boolean;
  readonly actorName: (actor: InteractionDef) => string;
  private readonly ordinaryDialogue?: (actor: InteractionDef, areaId: string) => readonly string[] | undefined;
  readonly ambientSeed: number | 'classic';
  private readonly outdoorLife = new WeakMap<AreaRuntime, AmbientLife>();

  constructor(world: World, opts?: { save?: unknown; ambientSeed?: number; sink?: MapEventSink; initialPhoneOwned?: boolean;
    phoneClock?: () => number; phoneEpochClock?: () => number; phoneDataConfig?: Readonly<PhoneBudgetConfig>;
    storyWebPages?: readonly WebPage[];
    start?: Readonly<SpawnPoint>; portalGuard?: (portal: PortalDef) => boolean; canRide?: () => boolean;
    actorName?: (actor: InteractionDef) => string; ordinaryDialogue?: (actor: InteractionDef, areaId: string) => readonly string[] | undefined }) {
    this.world = world;
    this.ambientSeed = opts?.ambientSeed ?? 'classic';
    this.sink = opts?.sink;
    this.actorName = opts?.actorName ?? interactionDisplayName;
    this.ordinaryDialogue = opts?.ordinaryDialogue;
    this.start = opts?.start ?? world.start;
    this.rideAllowed = opts?.canRide ?? (() => true);
    this.phoneDataConfig = opts?.phoneDataConfig ?? PHONE_BUDGET_PROTOTYPE;
    const initialOwned = opts?.initialPhoneOwned ?? PHONE_INITIAL_OWNED;
    const saved = parseSave(opts?.save, world, initialOwned, this.phoneDataConfig);
    this.appearance = normalizeAppearance(saved?.appearance);
    this.assets = new PlayerAssets(saved?.assets);
    const start = saved
      ? { areaId: saved.areaId, x: saved.x, y: saved.y, facing: saved.facing }
      : positionAt(this.start);
    this.explorer = new MapExplorer(world, start, e => { this.onExplorerEvent(e); });
    this.explorer.portalGuard = opts?.portalGuard;
    this.explorer.dynamicBlocked = (from, to) => this.ambientArea === this.area && !!this.ambient?.blocksPlayer(from, to);
    this.phone = new PhoneModel(PHONE_CONTENT, { initialOwned, saved: saved?.phone,
      environment: { ...this.phoneLocation(start.areaId), paused: false, visible: true },
      clock: opts?.phoneClock, epochClock: opts?.phoneEpochClock, budgetConfig: this.phoneDataConfig, webPages: opts?.storyWebPages });
  }

  get player(): PlayerPosition { return this.explorer.player; }
  set player(p: PlayerPosition) { this.seatExit = undefined; this.phone.tick(this.phoneLocation(p.areaId)); this.explorer.player = p; }
  get seated(): boolean { return this.seatExit !== undefined; }
  get inputLocked(): boolean { return this.scriptedInputLocked; }
  setInputLocked(locked: boolean): void {
    this.scriptedInputLocked = locked;
    if (locked) this.explorer.halt();
  }
  get area(): AreaRuntime { return this.explorer.area; }
  get ambientLife(): AmbientLife {
    if (this.ambientArea !== this.area || !this.ambient) {
      const area = this.area;
      this.ambientArea = area;
      const seed = this.ambientSeed === 'classic' ? undefined : this.ambientSeed;
      this.ambient = this.outdoorLife.get(area) ?? new AmbientLife(area, seed);
      if (area.def.kind === 'outdoor') this.outdoorLife.set(area, this.ambient);
    }
    return this.ambient;
  }
  advanceAmbient(dt: number): void { this.ambientLife.advanceBy(dt, this.player); }
  get moving(): boolean { return this.explorer.moving; }
  get facingVector(): Readonly<{ x: number; y: number }> { return this.explorer.facingVector; }
  get visualFacingVector(): Readonly<{ x: number; y: number }> { return this.explorer.visualFacingVector; }
  get walkTime(): number { return this.explorer.walkTime; }
  get running(): boolean { return this.explorer.running; }
  get riding(): boolean { return this.explorer.riding; }
  get dialog(): DialogState | null { return this.dialogs.current; }
  set dialog(d: DialogState | null) { this.dialogs.current = d; }

  on(fn: (e: MapEvent) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  private emit(e: MapEvent): DialogReply | void {
    const result = this.sink?.onMapEvent(e);
    for (const fn of this.listeners) fn(e);
    return result;
  }

  /** A blocked door explains itself with the sink's lines, without the player having to press a key. */
  private onExplorerEvent(e: MapEvent): void {
    const response = this.emit(e);
    if (e.type === 'portal-blocked' && response && !this.dialogs.current) this.say(response.speaker ?? '', response.lines, response.sources);
  }

  /** Whether the bicycle can be used at all (the story gives it after the errands). */
  get canRide(): boolean { return this.rideAllowed(); }

  /** Open a dialog that no interaction started (story narration, forced events). Returns false while one is open. */
  say(speaker: string, lines: readonly string[], sources?: DialogReply['sources']): boolean {
    if (this.dialogs.current) return false;
    if (!this.dialogs.open(speaker, lines, sources)) return false;
    this.explorer.halt();
    return true;
  }

  /** Move the player for a scene change (e.g. a new stage starting in the bedroom). Emits the usual area notification. */
  warp(spawn: Readonly<SpawnPoint>): boolean {
    const area = this.world.areas.get(spawn.areaId);
    const player = positionAt(spawn);
    if (!area || !canStand(area, player.x, player.y)) return false;
    this.explorer.halt();
    if (area.def.kind !== 'outdoor' && this.explorer.riding) this.explorer.toggleBicycle();
    this.player = player;
    this.emit({ type: 'area-enter', areaId: spawn.areaId });
    return true;
  }

  /** Movement pauses while a dialog is open. */
  update(dt: number, input: InputState): void {
    if (this.dialogs.current || this.inputLocked) { this.explorer.halt(); return; }
    if (this.seatExit) {
      if (!input.dir) return;
      // Return to the clear approach tile before normal collision-aware movement.
      const exit = this.seatExit;
      this.seatExit = undefined;
      this.explorer.player = exit;
    }
    this.explorer.update(dt, input);
  }

  /** Get on or off the bicycle (outdoors only, not during a dialog). */
  toggleBicycle(): boolean {
    if (this.inputLocked || this.dialogs.current || (!this.explorer.riding && !this.rideAllowed())) return false;
    return this.explorer.toggleBicycle();
  }

  facingInteraction(): InteractionDef | undefined { return this.explorer.facingInteraction(); }

  adjacentNpc(matches: (actor: InteractionDef) => boolean): InteractionDef | undefined {
    const { area, player } = this;
    const x = pxToTile(player.x), y = pxToTile(player.y - 4);
    for (const { dx, dy } of Object.values(DIR)) {
      const tx = x + dx, ty = y + dy;
      if (tx < 0 || ty < 0 || tx >= area.width || ty >= area.height) continue;
      const actor = area.interactionAt.get(ty * area.width + tx);
      if (actor?.kind === 'npc' && matches(actor)) return actor;
    }
  }

  /** Advance an open dialog, or interact with what the player faces. */
  action(): void {
    if (this.dialogs.current) { this.dialogs.advance(); return; }
    if (this.inputLocked) return;
    const target = this.explorer.facingInteraction();
    if (!target || this.seated) return;
    const response = this.emit({ type: 'interact', areaId: this.player.areaId, interactionId: target.id, eventKey: target.eventKey });
    const chair = response?.seat && target.kind === 'object' ? this.area.objects.find(o =>
      o.kind === 'chair-wood' && o.w === 1 && o.h === 1 && o.x >= target.x && o.y >= target.y
      && o.x < target.x + (target.w ?? 1) && o.y < target.y + (target.h ?? 1)
      && !this.area.interactions.some(actor => actor.kind === 'npc' && actor.x === o.x && actor.y === o.y)) : undefined;
    if (chair) {
      this.seatExit = { ...this.player };
      this.explorer.player = positionAt({ areaId: this.player.areaId, x: chair.x, y: chair.y, facing: chair.facing ?? 'up' });
      this.explorer.halt();
    }
    const lines = response ? response.lines : this.ordinaryDialogue?.(target, this.player.areaId) ?? target.lines;
    if (this.dialogs.open(response?.speaker ?? this.actorName(target), lines, response?.sources)) this.explorer.halt();
  }

  setAppearance(a: PlayerAppearance): void {
    this.appearance = normalizeAppearance(a);
  }

  /** Seat a scripted arrival without emitting another story interaction. */
  seatAt(eventKey: string, areaId = this.player.areaId): boolean {
    const area = this.world.areas.get(areaId);
    const target = area?.interactions.find(actor => actor.kind === 'object' && actor.eventKey === eventKey);
    if (!area || !target) return false;
    const chair = area.objects.find(object => object.kind === 'chair-wood' && object.w === 1 && object.h === 1 &&
      object.x >= target.x && object.y >= target.y && object.x < target.x + (target.w ?? 1) && object.y < target.y + (target.h ?? 1) &&
      !area.interactions.some(actor => actor.kind === 'npc' && actor.x === object.x && actor.y === object.y));
    if (!chair) return false;
    const facing = chair.facing ?? 'up';
    const approaches = Object.values(DIR).map(({ dx, dy }) =>
      positionAt({ areaId, x: chair.x + dx, y: chair.y + dy, facing }));
    const exit = approaches.find(point => canStand(area, point.x, point.y) &&
      !area.portalAt.has(pxToTile(point.y - 4) * area.width + pxToTile(point.x)));
    if (!exit) return false;
    const changedArea = this.player.areaId !== areaId;
    this.player = positionAt({ areaId, x: chair.x, y: chair.y, facing });
    this.seatExit = exit;
    this.explorer.halt();
    if (changedArea) this.emit({ type: 'area-enter', areaId });
    return true;
  }

  /** The travel session confirms the trip; Game validates landing and emits the normal area notification. */
  arriveByTrain(destination: Readonly<SpawnPoint>): boolean {
    if (this.dialogs.current || !Number.isInteger(destination.x) || !Number.isInteger(destination.y) ||
        !['up', 'down', 'left', 'right'].includes(destination.facing)) return false;
    const area = this.world.areas.get(destination.areaId);
    const player = positionAt(destination);
    if (!area || !canStand(area, player.x, player.y) || area.portalAt.has(destination.y * area.width + destination.x)) return false;
    this.explorer.halt();
    this.player = player;
    this.emit({ type: 'area-enter', areaId: destination.areaId });
    return true;
  }

  private phoneLocation(areaId: string): Pick<PhoneUsageContext, 'areaId' | 'areaKind' | 'facilityId'> {
    const area = this.world.areas.get(areaId);
    const facilities = new Set(area?.def.portals.flatMap(portal => portal.facilityId ? [portal.facilityId] : []) ?? []);
    const facilityId = facilities.size === 1 ? [...facilities][0] : undefined;
    return { areaId, areaKind: area?.def.kind ?? 'outdoor', facilityId };
  }

  /** Settle the previous interval before switching to the player's current area. */
  updatePhoneLocation(): void { this.phone.tick(this.phoneLocation(this.player.areaId)); }

  /** Back to the start point. Appearance, money and inventory are kept. */
  reset(): void {
    if (this.inputLocked) return;
    this.seatExit = undefined;
    this.explorer.reset(positionAt(this.start));
    this.updatePhoneLocation();
    this.dialogs.close();
    this.emit({ type: 'area-enter', areaId: this.start.areaId });
  }

  serialize(): SaveData {
    this.updatePhoneLocation();
    return createSave(this.world, this.seatExit ?? this.player, this.appearance, this.assets.snapshot(), this.phone.save(), this.phoneDataConfig);
  }
}
