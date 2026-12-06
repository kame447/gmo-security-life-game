import { hash2 } from '../core/coords';

/** Keep browser automation reproducible and manual play variable. */
export function selectAmbientSeed(
  { development, automated, requested }: { development: boolean; automated: boolean; requested: string | null },
  now = new Date(), random = Math.random,
): number | undefined {
  if (development) {
    if (requested === 'classic') return undefined;
    const fixed = requested?.trim() ? Number(requested) : NaN;
    if (Number.isSafeInteger(fixed)) return fixed;
    if (automated && requested !== 'random') return undefined;
  }
  return Math.floor(random() * 0x1_0000_0000) ^ Math.floor(now.getTime() / 3_600_000);
}

export type AmbientChoice = (actor: number, outing: number, trait: number) => number;

/** Stateless draws keep route choices independent of frame timing and actor update order. */
export function ambientChoice(seed: number): AmbientChoice {
  return (actor, outing, trait) => hash2(actor, outing, seed ^ Math.imul(trait, 0x9e3779b1));
}
