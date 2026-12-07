/**
 * 保存データの形式と検証。保存先（localStorage など）は app/ 側が持つ。
 * v1 の位置・外見・資産・スマホを欄ごとに復旧する。
 */
import { normalizeAppearance, type PlayerAppearance } from '../core/appearance';
import { feetAtTile, TILE, type Facing } from '../core/coords';
import { canStand, positionAt, type PlayerPosition } from '../map/explorer';
import { PHONE_INITIAL_OWNED } from '../phone/config';
import { PHONE_BUDGET_PROTOTYPE, type PhoneBudgetConfig } from '../phone/budget-config';
import { parsePhoneSave, type PhoneSave } from '../phone/save';
import type { AreaRuntime, World } from '../world';
import { normalizeAssets, type AssetSnapshot } from './assets';

export interface SaveData {
  v: 1;
  variantId: string;
  areaId: string;
  x: number;
  y: number;
  facing: Facing;
  /** Optional for v1 saves made before appearance customization was added. */
  appearance?: PlayerAppearance;
  /** Optional for v1 saves made before money/inventory was added. */
  assets?: AssetSnapshot;
  /** Optional for saves from before the phone prototype. */
  phone?: PhoneSave;
  /** Story progress (story/state.ts validates it). Kept raw here; absent for free-play saves. */
  story?: unknown;
  /** Additive v1 section, validated by LifeState when the game starts. */
  life?: unknown;
}

const FACINGS: readonly unknown[] = ['up', 'down', 'left', 'right'];

export function createSave(world: World, player: PlayerPosition, appearance: PlayerAppearance,
  assets?: AssetSnapshot, phone?: PhoneSave, config: Readonly<PhoneBudgetConfig> = PHONE_BUDGET_PROTOTYPE): SaveData {
  return { v: 1, variantId: world.variant.id, ...player, appearance: normalizeAppearance(appearance),
    assets: normalizeAssets(assets), phone: parsePhoneSave(phone, PHONE_INITIAL_OWNED, config) };
}

/** Recover blocked indoor feet after a renovation or actor placement. Active seats are intentional overlaps. */
export function recoverInteriorPosition(area: AreaRuntime, player: PlayerPosition, seated = false): PlayerPosition | undefined {
  if (seated || canStand(area, player.x, player.y) || area.def.kind !== 'indoor'
    || player.x < 0 || player.y < 0 || player.x >= area.width * TILE || player.y >= area.height * TILE) return;
  // A nearby open pocket is not enough: the restored position must lead to a real exit.
  const reachable = new Set<number>(), queue: number[] = [];
  const visit = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= area.width || y >= area.height) return;
    const cell = y * area.width + x, feet = feetAtTile(x, y);
    if (reachable.has(cell) || !canStand(area, feet.x, feet.y)) return;
    reachable.add(cell); queue.push(cell);
  };
  for (const cell of area.portalAt.keys()) visit(cell % area.width, Math.floor(cell / area.width));
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head], x = cell % area.width, y = Math.floor(cell / area.width);
    visit(x - 1, y); visit(x + 1, y); visit(x, y - 1); visit(x, y + 1);
  }
  let nearest: PlayerPosition | undefined, distance = Infinity;
  for (let y = 1; y < area.height - 1; y++) for (let x = 1; x < area.width - 1; x++) {
    if (!reachable.has(y * area.width + x) || area.portalAt.has(y * area.width + x)) continue;
    const feet = feetAtTile(x, y);
    const candidateDistance = (feet.x - player.x) ** 2 + (feet.y - player.y) ** 2;
    if (candidateDistance >= distance || !canStand(area, feet.x, feet.y)) continue;
    nearest = { ...player, ...feet };
    distance = candidateDistance;
  }
  return nearest;
}

/** Unsupported envelopes are rejected; damaged position fields reset only the position. */
export function parseSave(raw: unknown, world: World, initialPhoneOwned = PHONE_INITIAL_OWNED,
  config: Readonly<PhoneBudgetConfig> = PHONE_BUDGET_PROTOTYPE): SaveData | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const s = raw as Partial<SaveData>;
  if (s.v !== 1 || s.variantId !== world.variant.id) return null;
  const area = typeof s.areaId === 'string' ? world.areas.get(s.areaId) : undefined;
  const candidate: PlayerPosition | undefined = area && typeof s.x === 'number' && typeof s.y === 'number' &&
    Number.isFinite(s.x) && Number.isFinite(s.y) && FACINGS.includes(s.facing)
    ? { areaId: area.def.id, x: s.x, y: s.y, facing: s.facing as Facing }
    : undefined;
  const player = area && candidate
    ? (canStand(area, candidate.x, candidate.y) ? candidate : recoverInteriorPosition(area, candidate)) ?? positionAt(world.start)
    : positionAt(world.start);
  return { v: 1, variantId: world.variant.id, ...player,
    appearance: normalizeAppearance(s.appearance), assets: normalizeAssets(s.assets),
    phone: parsePhoneSave(s.phone, initialPhoneOwned, config),
    ...(s.story !== undefined ? { story: s.story } : {}),
    ...(s.life !== undefined ? { life: s.life } : {}) };
}
