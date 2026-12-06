/** Local fictional game identifier; never a real-device authentication mechanism. */
export const PIN_PREFIXES = ['27', '46', '83'] as const;
export const PIN_SUFFIXES = ['15', '39', '62'] as const;
export type ScreenPinId = `pin-${number}-${number}` | `game-pin-${string}`;
export type ScreenPinSave = 'setup' | 'deferred' | ScreenPinId;
// A reversible permutation is only a game-state token, not cryptographic protection.
export function encodeScreenPin(digits: string): ScreenPinId | undefined {
  if (!/^\d{4}$/.test(digits)) return undefined;
  return `game-pin-${((Number(digits) * 7919 + 3147) % 10000).toString().padStart(4,'0')}`;
}
export function isScreenPinId(value: unknown): value is ScreenPinId {
  return typeof value === 'string' && /^(?:pin-[0-2]-[0-2]|game-pin-\d{4})$/.test(value);
}
export function parseScreenPin(value: unknown): ScreenPinSave | undefined {
  if (typeof value === 'string' && /^pin-game-[0-9]{4}$/.test(value)) return encodeScreenPin(value.slice(9));
  return value === 'setup' || value === 'deferred' || isScreenPinId(value) ? value : undefined;
}
export function pinDisplay(id: ScreenPinId): string {
  if (id.startsWith('game-pin-')) {
    const n = Number(id.slice(9));
    return (((n - 3147 + 10000) * 7679) % 10000).toString().padStart(4,'0');
  }
  const [, prefix, suffix] = id.split('-');
  return PIN_PREFIXES[Number(prefix)] + PIN_SUFFIXES[Number(suffix)];
}
export const SCREEN_LOCK_IDLE_MS = 60_000;
