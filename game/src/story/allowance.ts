import type { MapEvent } from '../core/types';
import { dialogReply, systemLine, type DialogReply } from '../events/dialog';
import type { LifeState } from '../events/life-state';
import type { PlayerAssets } from '../state/assets';
import type { StoryPhase } from './state';

export const ALLOWANCE_HINT = 'ヘルプ：お父さんにお小遣いを貰おう。';
export const ALLOWANCE_YEN = 1_000;
const PENDING_PRICE = 'early-allowance.required-yen';

/** Part-time jobs are available from high school, including optional jobs. */
export function earlyAllowanceEligible(phase: StoryPhase, stageId: string): boolean {
  return phase === 'meet-mother' || phase === 'errands' || phase === 'return-home' ||
    ((phase === 'stage' || phase === 'milestone') && stageId === 'junior-high');
}

export class EarlyAllowance {
  constructor(private readonly life: LifeState, private readonly assets: PlayerAssets,
    readonly eligible: () => boolean, private readonly save: () => void) {}

  private clear(): void {
    if (!this.life.stats.has(PENDING_PRICE)) return;
    this.life.stats.delete(PENDING_PRICE);
    this.save();
  }

  hint(): string | undefined {
    const price = this.life.stat(PENDING_PRICE);
    if (!this.eligible() || !Number.isSafeInteger(price) || price <= this.assets.moneyYen) {
      this.clear();
      return;
    }
    return ALLOWANCE_HINT;
  }

  /** Only an actually unaffordable purchase opens a new request. */
  request(price: number): string | undefined {
    if (!this.eligible() || !Number.isSafeInteger(price) || price <= this.assets.moneyYen) return;
    if (this.life.stat(PENDING_PRICE) !== price) {
      this.life.stats.set(PENDING_PRICE, price);
      this.save();
    }
    return ALLOWANCE_HINT;
  }

  onMapEvent(event: MapEvent): DialogReply | undefined {
    if (event.type !== 'interact' || event.areaId !== 'home-family-interior' ||
        event.eventKey !== 'home.father' || event.interactionId !== 'home-father' || !this.hint()) return;
    if (!this.assets.changeMoney(ALLOWANCE_YEN).ok) return;
    this.clear();
    return dialogReply('お父さん', [
      'お小遣いが足りなくなったのか。これで必要なものを買っておいで。次は残りのお金もよく確かめような。',
      systemLine('お小遣いを1,000円もらった！'),
    ]);
  }
}
