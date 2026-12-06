import { hash2 } from '../core/coords';

/** Production uses session entropy. The development server starts reproducible scenarios. */
export function selectAmbientSeed(development: boolean, requested: string | null,
  now = new Date(), random = Math.random): number | undefined {
  if (development && requested !== 'random') {
    const fixed = requested?.trim() ? Number(requested) : NaN;
    return Number.isSafeInteger(fixed) ? fixed : undefined;
  }
  return Math.floor(random() * 0x1_0000_0000) ^ Math.floor(now.getTime() / 3_600_000);
}

export type AmbientChoice = (actor: number, outing: number, trait: number) => number;

/** Stateless draws keep route choices independent of frame timing and actor update order. */
export function ambientChoice(seed: number): AmbientChoice {
  return (actor, outing, trait) => hash2(actor, outing, seed ^ Math.imul(trait, 0x9e3779b1));
}
