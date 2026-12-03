/** Life-stage appearance is derived at render time; saved identities stay unchanged. */
const grayLevel: Readonly<Record<string, number>> = { university: 1, work: 2, later: 3 };
const grayMix = [0, .25, .55, .9];
const family = new Set(['mother', 'father']);

export function agedNpcId(name: string, stage?: string): string {
  const level = stage ? grayLevel[stage] ?? 0 : 0;
  return level > 0 && family.has(name) ? name + '@gray' + level : name;
}

function mix(source: string | undefined, target: string, t: number): string | undefined {
  if (!source || !/^#[0-9a-f]{6}$/i.test(source)) return source;
  const a = Number.parseInt(source.slice(1), 16), b = Number.parseInt(target.slice(1), 16);
  const ch = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}

export function agedHairColors<T extends Record<string, string>>(colors: T, tone?: string): T {
  const t = grayMix[Number(/^gray([1-3])$/.exec(tone ?? '')?.[1] ?? 0)] ?? 0;
  if (!t) return colors;
  const result: Record<string, string> = { ...colors };
  for (const [key, target] of [['h', '#c9c7bf'], ['H', '#e6e4dc'], ['d', '#9a988e']]) {
    const value = mix(colors[key], target, t);
    if (value) result[key] = value;
  }
  return result as T;
}
