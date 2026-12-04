/** Fictional device PIN: a finite set of game tokens, not real authentication. */
export const PIN_PREFIXES = ['27', '46', '83'] as const;
export const PIN_SUFFIXES = ['15', '39', '62'] as const;
export type ScreenPinId = `pin-${number}-${number}`;
export type ScreenPinSave = 'setup' | 'deferred' | ScreenPinId;
export function parseScreenPin(value: unknown): ScreenPinSave | undefined {
  return value === 'setup' || value === 'deferred' ||
    (typeof value === 'string' && /^pin-[0-2]-[0-2]$/.test(value)) ? value as ScreenPinSave : undefined;
}
export function isScreenPinId(value: unknown): value is ScreenPinId {
  return typeof value === 'string' && /^pin-[0-2]-[0-2]$/.test(value);
}
export function pinDisplay(id: ScreenPinId): string {
  const [, prefix, suffix] = id.split('-');
  return PIN_PREFIXES[Number(prefix)] + PIN_SUFFIXES[Number(suffix)];
}
export const SCREEN_LOCK_IDLE_MS = 60_000;
