import type { MapEvent } from '../../core/types';
import type { PhoneModel } from '../../phone/model';
import type { AssetResult, PlayerAssets } from '../../state/assets';
import type { StoryEventDef } from '../score';

type InteractionSignal = Extract<MapEvent, { type: 'interact' }>;
type PhoneSignal = { type: 'mail' | 'web' | 'chat'; target: string };

export type ExperienceSignal = InteractionSignal | PhoneSignal;
export type ExperienceTrigger =
  | { type: 'interact'; eventKey: string; areaIds?: readonly string[] }
  | PhoneSignal;

export interface ExperienceHandoff {
  kind: 'receive' | 'give' | 'show';
  itemId: string;
  quantity?: number;
  /** Dialogue shown while the scene is still available after an unsuccessful handoff. */
  unavailable: readonly string[];
}

/** A scene reuses life-event choices and adds the action that opens it. */
export interface ExperienceScene<Event extends StoryEventDef = StoryEventDef> {
  event: Event;
  trigger: ExperienceTrigger;
  handoff?: ExperienceHandoff;
  /** Only actions possible at this particular interaction; the event catalog retains all choices. */
  choiceIds?: readonly string[];
}

export function matchesExperienceTrigger(trigger: ExperienceTrigger, signal: ExperienceSignal): boolean {
  if (trigger.type === 'interact') {
    return signal.type === 'interact' && signal.eventKey === trigger.eventKey &&
      (!trigger.areaIds || trigger.areaIds.includes(signal.areaId));
  }
  return signal.type === trigger.type && signal.target === trigger.target;
}

/** Read a displayed destination. A delivered notification or missing web page is not a visit. */
export function experiencePhoneSignal(phone: Pick<PhoneModel, 'isOpen' | 'currentApp' | 'currentMail' | 'webView' | 'currentChatThread'>): ExperienceSignal | undefined {
  if (!phone.isOpen) return;
  switch (phone.currentApp?.id) {
    case 'mail': {
      const id = phone.currentMail?.id;
      return id ? { type: 'mail', target: id } : undefined;
    }
    case 'web': {
      const view = phone.webView;
      return view.kind === 'page' && view.page ? { type: 'web', target: view.page.address } : undefined;
    }
    case 'messages': {
      const id = phone.currentChatThread;
      return id ? { type: 'chat', target: id } : undefined;
    }
  }
}

/** Apply the handoff once, before recording the corresponding story step. */
export function applyExperienceHandoff(assets: Pick<PlayerAssets, 'addItem' | 'removeItem' | 'quantity'>,
  handoff: ExperienceHandoff): AssetResult {
  const quantity = handoff.quantity ?? 1;
  switch (handoff.kind) {
    case 'receive': return assets.addItem(handoff.itemId, quantity);
    case 'give': return assets.removeItem(handoff.itemId, quantity);
    case 'show':
      if (!Number.isSafeInteger(quantity) || quantity <= 0) return { ok: false, reason: 'invalid-amount' };
      return assets.quantity(handoff.itemId) >= quantity ? { ok: true } : { ok: false, reason: 'insufficient-items' };
  }
}
