import { hash2 } from '../core/coords';

/** A day's traffic takes a different course, while tests can supply a fixed seed. */
export function sessionAmbientSeed(now = new Date(), random = Math.random): number {
  return Math.floor(random() * 0x1_0000_0000) ^ Math.floor(now.getTime() / 3_600_000);
}

export type AmbientChoice = (actor: number, outing: number, trait: number) => number;

/** Stateless draws keep route choices independent of frame timing and actor update order. */
export function ambientChoice(seed: number): AmbientChoice {
  return (actor, outing, trait) => hash2(actor, outing, seed ^ Math.imul(trait, 0x9e3779b1));
}
