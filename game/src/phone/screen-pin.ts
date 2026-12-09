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

/** 近くの人に当てられやすい暗証番号：同じ数字の繰り返し、連番（昇順・降順）、abab、年号の型。ゲーム内の教育用の判定。 */
export function isGuessablePin(id: ScreenPinId): boolean {
  const digits = pinDisplay(id);
  const d = digits.split('').map(Number);
  const steps = d.slice(1).map((value, index) => (value - d[index] + 10) % 10);
  return d.every(value => value === d[0]) || steps.every(step => step === 1) || steps.every(step => step === 9) ||
    (d[0] === d[2] && d[1] === d[3]) || /^(?:19|20)\d\d$/.test(digits);
}
export type ScreenPinStrength = 'none' | 'weak' | 'strong';
/** 保存された状態から強さだけを返す。未設定・あとで設定する・初期状態は 'none'。値そのものは返さない。 */
export function screenPinStrength(pin: ScreenPinSave | undefined): ScreenPinStrength {
  if (!isScreenPinId(pin)) return 'none';
  return isGuessablePin(pin) ? 'weak' : 'strong';
}
