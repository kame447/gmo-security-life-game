import { TRANSIT_IC_CARD_ID } from '../data/items';
import { feetAtTile, pxToTile } from '../core/coords';
import type { MapEvent, SpawnPoint } from '../core/types';
import { canStand, positionAt } from '../map/explorer';
import type { Game } from '../session/game';
import { purchase, type PurchaseResult, type ShopAssetsPort } from '../shop/purchase';
import { RailwayNetwork, type RailwayStation } from '../world/railway';
import { directionBetween, type Direction, type Heading } from './direction';
import { stationFare, STATION_FARES, TICKET_STATION_NAMES, type StationFare } from './fares';
import { TravelMenu, type TravelMenuState } from './menu';
import { TRAVEL_LINES } from './network';
import { outsideOf, readStationFlows, type StationFlow, type StationGate, type StationPlatform } from './stations';

/** 改札で切符を使って確定した1回の乗車。 */
export interface RideRequest {
  readonly originId: string;
  readonly destinationId: string;
  readonly direction: Direction;
  /** 発車して出ていく向き。 */
  readonly heading: Heading;
  /** 出発駅の乗るホーム、到着駅の降りるホーム（同じ方向）、到着駅の下車位置。数値は getStationFlow が持つ。 */
  readonly boardPlatform: StationPlatform;
  readonly alightPlatform: StationPlatform;
  /** 出発駅・到着駅の改札（前・内側・外の位置を持つ）と、到着駅の改札の外（到着の確定の位置）。 */
  readonly originGate: StationGate;
  readonly destinationGate: StationGate;
  readonly outside: ReturnType<typeof outsideOf>;
  readonly originAreaId: string;
  readonly destinationAreaId: string;
}

export type TravelResult =
  | { readonly ok: true; readonly originId: string; readonly destinationId: string }
  | { readonly ok: false; readonly reason: 'not-riding' | 'destination-unavailable' };

type MenuKind = 'buy' | 'ride';
type OpenMenu = Exclude<TravelMenuState, { step: 'closed' }>;
export type TravelView = (OpenMenu & { readonly kind: MenuKind })
  | { readonly step: 'notice'; readonly kind: MenuKind; readonly message: string }
  | { readonly step: 'closed' | 'exit' | 'riding' };
export type TravelConfirmation = { readonly kind: 'buy'; readonly result: PurchaseResult }
  | { readonly kind: 'ride'; readonly ride: RideRequest };

/** false means no transition occurred; the shared Game may emit its normal area-enter event on success. */
export type TravelArrival = (destination: Readonly<SpawnPoint>) => boolean;

type Mode = 'closed' | MenuKind | 'notice' | 'exit' | 'riding' | 'arriving';

/**
 * 券売機で片道切符を購入し、南側の改札で使う。北側からはそのまま出場できる。
 * 位置を変えるのは commitArrival() と passExit() だけ。
 */
export class TrainTravelSession {
  private readonly menu = new TravelMenu();
  private mode: Mode = 'closed';
  private ride: { request: RideRequest; itemId?: string; icFareYen?: number } | null = null;
  private notice: Extract<TravelView, { step: 'notice' }> | null = null;
  private exitGateRef: StationGate | null = null;

  constructor(private readonly game: Pick<Game, 'player' | 'world' | 'dialog' | 'facingInteraction'> & { readonly assets: ShopAssetsPort },
    private readonly railway: RailwayNetwork, private readonly arrive?: TravelArrival,
    private readonly flows: readonly StationFlow[] = readStationFlows(), private readonly lineOrder: readonly string[] = TRAVEL_LINES[0].stations,
    private readonly canSpend: (amount: number) => boolean = () => true,
    private readonly allowFareSupport: (originId: string, destinationId: string) => boolean = () => false,
    private readonly onInsufficientFunds: (price: number) => string | undefined = () => undefined) {}

  get isOpen(): boolean { return this.mode !== 'closed'; }
  get isRiding(): boolean { return this.mode === 'riding' || this.mode === 'arriving'; }
  get isDeparting(): boolean { return this.ride?.request.originAreaId === this.game.player.areaId; }
  /** 出場の動きが通る改札。 */
  get exitGate(): StationGate | null { return this.exitGateRef; }

  get state(): TravelView {
    const state = this.menu.state;
    if (state.step !== 'closed' && (this.mode === 'buy' || this.mode === 'ride')) return { ...state, kind: this.mode };
    if (this.mode === 'notice' && this.notice) return this.notice;
    return this.mode === 'exit' ? { step: 'exit' } : this.isRiding ? { step: 'riding' } : { step: 'closed' };
  }

  private facing(area: string, id: string, key: string): boolean {
    const player = this.game.player, world = this.game.world.areas.get(player.areaId), target = world && this.game.facingInteraction();
    return !this.game.dialog && player.areaId === area && !!world && canStand(world, player.x, player.y) && target?.id === id && target.eventKey === key;
  }

  /** 改札の南側から上向き＝入場、北側から下向き＝出場。それ以外は null。 */
  private gateSide(gate: NonNullable<StationFlow['gate']>): 'south' | 'north' | null {
    const player = this.game.player, x = pxToTile(player.x), y = pxToTile(player.y - 4);
    if (x < gate.tile.x || x >= gate.tile.x + gate.w) return null;
    if (y === gate.tile.y + 1 && player.facing === 'up') return 'south';
    return y === gate.tile.y - 1 && player.facing === 'down' ? 'north' : null;
  }

  private showNotice(kind: MenuKind, message: string): void {
    this.notice = { step: 'notice', kind, message };
    this.mode = 'notice';
  }

  get hasICCard(): boolean { return this.game.assets.quantity(TRANSIT_IC_CARD_ID) > 0; }
  get icBalance(): number { return this.game.assets.icBalanceYen ?? 0; }
  paymentFor(originId: string, destinationId: string): 'ticket' | 'ic' | undefined {
    const fare = stationFare(originId, destinationId);
    if (!fare) return;
    if (this.game.assets.quantity(fare.itemId) > 0) return 'ticket';
    if (this.hasICCard && this.icBalance >= fare.priceYen) return 'ic';
  }
  canReceiveFareSupport(originId: string, destinationId: string): boolean {
    const fare = stationFare(originId, destinationId);
    const available = this.game.assets.moneyYen + (this.hasICCard ? this.icBalance : 0);
    return !!fare && this.allowFareSupport(originId, destinationId) && available < fare.priceYen && this.game.assets.quantity(fare.itemId) === 0;
  }

  private receiveFareSupport(fare: StationFare): PurchaseResult {
    if (!this.canReceiveFareSupport(fare.originId, fare.destinationId) ||
        !this.game.assets.apply({ moneyDeltaYen: 0, itemDeltas: [{ itemId: fare.itemId, quantityDelta: 1 }] }).ok) {
      this.showNotice('buy', '移動用の切符を受け取れませんでした。所持金と持ち物を確認してください。');
      return { ok: false, reason: 'unavailable' };
    }
    this.showNotice('buy', '移動用の切符を1枚受け取りました。改札で使ってください。');
    return { ok: true, itemId: fare.itemId, paidYen: 0, balanceYen: this.game.assets.moneyYen, quantity: 1, boughtQuantity: 1 };
  }
  chargeCard(amount: number): boolean {
    if (this.mode !== 'buy' || this.menu.state.step !== 'destinations' || !this.hasICCard || ![500, 1000].includes(amount)) return false;
    const flow = this.flows.find(f => f.gate.areaId === this.game.player.areaId);
    if (!flow || !this.facing(flow.gate.areaId, flow.machine.interaction.id, flow.machine.interaction.eventKey)) return false;
    this.menu.cancel();
    if (this.game.assets.moneyYen < amount) {
      const help = this.onInsufficientFunds(amount);
      if (help) {
        this.showNotice('buy', `所持金が足りません。 ${help}`);
        return false;
      }
    }
    if (!this.canSpend(amount)) { this.showNotice('buy', 'ノートを買うお金は残しておこう。'); return false; }
    const result = this.game.assets.apply({ moneyDeltaYen: -amount, icDeltaYen: amount, itemDeltas: [] });
    this.showNotice('buy', result.ok ? `${amount}円チャージしました。ICカード残高：${this.icBalance}円` : '所持金またはカードの上限を確認してください。');
    return result.ok;
  }

  private openMenu(kind: MenuKind, origin: RailwayStation): void {
    const destinations = this.railway.destinations(origin.id).filter(station => {
      const fare = stationFare(origin.id, station.id);
      return fare && (kind === 'buy' || this.paymentFor(origin.id, station.id) !== undefined);
    });
    const choice = (station: RailwayStation) => ({ id: station.id, name: TICKET_STATION_NAMES[station.id] ?? station.name });
    if (!this.menu.open(choice(origin), destinations.map(choice))) {
      const hasTicket = STATION_FARES.some(fare => this.game.assets.quantity(fare.itemId) > 0);
      this.showNotice(kind, kind === 'buy' ? 'ここで買える切符はありません。'
        : this.hasICCard ? 'ICカードの残高が足りません。券売機でチャージするか、切符を購入してください。' : `${hasTicket ? 'この駅から使える切符がありません。' : '切符がありません。'}券売機で行き先の切符を買ってください。`);
      return;
    }
    this.mode = kind;
    if (kind === 'ride' && destinations.length === 1) this.menu.select(destinations[0].id);
  }

  /** 券売機と改札を受け取り、のりばの案内などは通常の会話に渡す。 */
  begin(event: MapEvent): boolean {
    if (event.type !== 'interact' || this.isOpen || this.game.dialog) return false;
    for (const flow of this.flows) {
      const { gate, machine } = flow;
      if (event.areaId !== gate.areaId || !this.facing(event.areaId, event.interactionId, event.eventKey)) continue;
      const origin = this.railway.station(flow.stationId);
      if (!origin) continue;
      if (event.interactionId === machine.interaction.id && event.eventKey === machine.interaction.eventKey) {
        this.openMenu('buy', origin);
        return true;
      }
      if (event.interactionId !== gate.interactionId || event.eventKey !== gate.eventKey) continue;
      const side = this.gateSide(gate);
      if (!side) continue;
      if (side === 'south') this.openMenu('ride', origin);
      else { this.mode = 'exit'; this.exitGateRef = gate; }
      return true;
    }
    return false;
  }

  choose(id: string): boolean { return this.menu.select(id); }

  confirm(useFareSupport = false): TravelConfirmation | null {
    const kind = this.mode;
    if (kind !== 'buy' && kind !== 'ride') return null;
    const journey = this.menu.confirm();
    if (!journey) return null;
    const flow = this.flows.find(item => item.stationId === journey.originId), gate = flow?.gate;
    const fare = stationFare(journey.originId, journey.destinationId);
    this.mode = 'closed';
    if (!flow || !gate || !fare) return null;
    if (kind === 'buy') {
      const { id, eventKey } = flow.machine.interaction;
      if (!this.facing(gate.areaId, id, eventKey)) return null;
      if (useFareSupport) return { kind, result: this.receiveFareSupport(fare) };
      if (this.game.assets.moneyYen < fare.priceYen) {
        const help = this.onInsufficientFunds(fare.priceYen);
        if (help) {
          this.showNotice(kind, `お金が足りません。運賃は${fare.priceYen}円、所持金は${this.game.assets.moneyYen}円です。 ${help}`);
          return { kind, result: { ok: false, reason: 'insufficient-funds' } };
        }
      }
      if (!this.canSpend(fare.priceYen)) {
        this.showNotice(kind, 'ノートを買うお金は残しておこう。');
        return { kind, result: { ok: false, reason: 'unavailable' } };
      }
      const result = purchase(this.game.assets, fare);
      if (result.ok) this.showNotice(kind, '切符を1枚買いました。改札で使ってください。');
      else if (result.reason === 'insufficient-funds') {
        this.showNotice(kind, `お金が足りません。運賃は${fare.priceYen}円、所持金は${this.game.assets.moneyYen}円です。`);
      } else if (result.reason === 'quantity-limit') this.showNotice(kind, 'この行き先の切符をすでに持っています。');
      else this.showNotice(kind, '切符を買えませんでした。');
      return { kind, result };
    }
    if (this.gateSide(gate) !== 'south' || !this.facing(gate.areaId, gate.interactionId, gate.eventKey)) return null;
    const direction = directionBetween(this.lineOrder, journey.originId, journey.destinationId) ?? 'down';
    const platform = flow.platforms.find(item => item.direction === direction) ?? flow.platforms[0];
    const toFlow = this.flows.find(item => item.stationId === journey.destinationId);
    const alightPlatform = toFlow?.platforms.find(item => item.direction === direction) ?? toFlow?.platforms[0];
    if (!platform || !toFlow || !alightPlatform || !this.arrival(journey)) {
      this.showNotice(kind, 'いまはこの駅へ行けません。');
      return null;
    }
    const payment = this.paymentFor(journey.originId, journey.destinationId);
    const used = payment === 'ticket' ? { moneyDeltaYen: 0, itemDeltas: [{ itemId: fare.itemId, quantityDelta: -1 }] }
      : { moneyDeltaYen: 0, icDeltaYen: -fare.priceYen, itemDeltas: [] };
    if (!payment || !this.game.assets.apply(used).ok) {
      this.showNotice(kind, 'この行き先の切符がありません。券売機で切符を買ってください。');
      return null;
    }
    const ride: RideRequest = { originId: journey.originId, destinationId: journey.destinationId, direction, heading: platform.heading,
      boardPlatform: platform, alightPlatform, originGate: gate, destinationGate: toFlow.gate, outside: outsideOf(toFlow), originAreaId: gate.areaId, destinationAreaId: toFlow.gate.areaId };
    this.ride = { request: ride, ...(payment === 'ticket' ? { itemId: fare.itemId } : { icFareYen: fare.priceYen }) };
    this.mode = 'riding';
    return { kind, ride: { ...ride } };
  }

  back(): boolean {
    if (this.mode === 'buy' || this.mode === 'ride') {
      const state = this.menu.state;
      if (this.mode === 'ride' && state.step === 'confirm' && state.destinations.length === 1) {
        this.cancel();
        return true;
      }
      const changed = this.menu.back();
      if (this.menu.state.step === 'closed') this.mode = 'closed';
      return changed;
    }
    if (this.mode === 'exit' || this.mode === 'notice') { this.cancel(); return true; }
    return false;
  }
  cancel(): void {
    if (this.isRiding) return;
    this.menu.cancel();
    this.notice = null;
    this.exitGateRef = null;
    this.mode = 'closed';
  }

  /** 改札を北から出る。選択も確認も無い。位置の移動は到着と同じ共有フックを使う。 */
  passExit(): boolean {
    if (this.mode !== 'exit') return false;
    const gate = this.exitGateRef;
    this.cancel();
    if (!gate || this.gateSide(gate) !== 'north' || !this.facing(gate.areaId, gate.interactionId, gate.eventKey)) return false;
    const spawn = { areaId: gate.areaId, x: gate.outside.x, y: gate.outside.y, facing: gate.outside.facing };
    const area = this.game.world.areas.get(spawn.areaId), feet = feetAtTile(spawn.x, spawn.y);
    if (!area || !canStand(area, feet.x, feet.y) || area.portalAt.has(spawn.y * area.width + spawn.x)) return false;
    return this.arrive ? this.arrive(spawn) : ((this.game.player = positionAt(spawn)), true);
  }

  private arrival(ride: Pick<RideRequest, 'originId' | 'destinationId'>): Readonly<SpawnPoint> | undefined {
    const arrival = this.railway.destinations(ride.originId).find(station => station.id === ride.destinationId)?.arrival;
    const target = arrival && this.game.world.areas.get(arrival.areaId);
    if (!arrival || !target) return undefined;
    const feet = feetAtTile(arrival.x, arrival.y);
    return canStand(target, feet.x, feet.y) && !target.portalAt.has(arrival.y * target.width + arrival.x) ? arrival : undefined;
  }

  /** 出発した列車が画面の外にいる間に呼ぶ。位置を変える唯一の場所（到着）。 */
  commitArrival(): TravelResult {
    if (this.mode !== 'riding' || !this.ride) return { ok: false, reason: 'not-riding' };
    const { request, itemId, icFareYen } = this.ride;
    const arrival = this.arrival(request);
    // The arrival hook emits a synchronous map event. Prevent re-entry while it runs.
    this.mode = 'arriving';
    const moved = arrival && (this.arrive ? this.arrive({ ...arrival }) : ((this.game.player = positionAt(arrival)), true));
    this.ride = null;
    this.mode = 'closed';
    if (!moved) {
      this.game.assets.apply(itemId ? { moneyDeltaYen: 0, itemDeltas: [{ itemId, quantityDelta: 1 }] } : { moneyDeltaYen: 0, icDeltaYen: icFareYen, itemDeltas: [] });
      return { ok: false, reason: 'destination-unavailable' };
    }
    return { ok: true, originId: request.originId, destinationId: request.destinationId };
  }
}
