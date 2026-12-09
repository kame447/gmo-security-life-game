import type { InteractionDef, ObjectDef } from '../../core/types';
import type { LifeEventDirector } from '../../events/director';
import type { DialogReply } from '../../events/dialog';
import type { LifeCondition } from '../../events/life-events';
import type { LifeState } from '../../events/life-state';
import type { MailTextInput } from '../../phone/mail/types';
import type { WebPage } from '../../phone/web/types';
import type { PlayerAssets } from '../../state/assets';
import { toRuntime, type AreaRuntime, type World } from '../../world/runtime';
import type { StoryStep } from '../config';
import type { StoryEventDef } from '../score';
import { applyExperienceHandoff, matchesExperienceTrigger, type ExperienceScene, type ExperienceSignal } from './scene';

export interface ExperiencePosition {
  stageId: string;
  stepId?: string;
}

export interface ExperienceWindow {
  stageId: string;
  stepIds: readonly string[];
  when?: readonly LifeCondition[];
  /** Open throughout the stage (including after its required steps), not only at stepIds. */
  anyStep?: boolean;
}

export interface RegisteredExperienceScene {
  scene: ExperienceScene;
  mode: 'required' | 'preparation';
  at: ExperienceWindow;
}

export type ExperienceMail = MailTextInput & { id: string; at: ExperienceWindow };

export interface ExperiencePlacement {
  at: ExperienceWindow;
  areaId: string;
  interaction?: InteractionDef;
  object?: ObjectDef;
  /** Interactions taken out of the area while the window is open (someone who moved away, an old company's staff). */
  removeInteractionIds?: readonly string[];
  /** Furniture kinds cleared from the area while the window is open (desks moved out for a festival room). */
  removeObjectKinds?: readonly string[];
}

export interface ExperienceRegistration {
  events: readonly StoryEventDef[];
  steps?: readonly StoryStep[];
  scenes?: readonly RegisteredExperienceScene[];
  webPages?: readonly WebPage[];
  mail?: readonly ExperienceMail[];
  placements?: readonly ExperiencePlacement[];
}

type ExperienceState = Pick<LifeState, 'meets' | 'experienced'>;
type HandoffAssets = Pick<PlayerAssets, 'addItem' | 'removeItem' | 'quantity'>;
type SceneDialogue = DialogReply;

/** The evaluation catalog also includes retired choices that must never be offered again. */
export function assertSavedStoryChoices(base: readonly StoryEventDef[], evaluation: readonly StoryEventDef[]): void {
  const byId = new Map(evaluation.map(event => [event.id, event]));
  for (const previous of base) {
    const replacement = byId.get(previous.id);
    for (const choice of previous.choices ?? []) {
      const next = replacement?.choices?.find(item => item.id === choice.id);
      const before = new Map(Object.entries(choice.score ?? {}).filter(([, value]) => value !== undefined));
      const after = new Map(Object.entries(next?.score ?? {}).filter(([, value]) => value !== undefined));
      if (!next || before.size !== after.size || [...before].some(([key, value]) => after.get(key) !== value) ||
          next.memory !== choice.memory || (Boolean(choice.memory) && previous.category !== replacement?.category)) {
        throw new Error(`Experience changes a saved choice: ${previous.id}/${choice.id}`);
      }
    }
  }
}

/** Replace only the supplied event IDs. Keeping the old position preserves ordinary event lookup order. */
export function experienceEventDefinitions(base: readonly StoryEventDef[],
  modules: readonly ExperienceRegistration[]): StoryEventDef[] {
  const definitions = new Map(base.map(event => [event.id, event]));
  const registered = new Set<string>();
  for (const module of modules) {
    for (const def of module.events) {
      if (registered.has(def.id)) throw new Error(`Experience event registered twice: ${def.id}`);
      registered.add(def.id);
      definitions.set(def.id, def);
    }
  }
  return [...definitions.values()];
}

export function experienceWindowOpen(window: ExperienceWindow, position: ExperiencePosition,
  state: Pick<LifeState, 'meets'>): boolean {
  return window.stageId === position.stageId &&
    (window.anyStep === true || (position.stepId !== undefined && window.stepIds.includes(position.stepId))) &&
    state.meets(window.when);
}

function sceneAvailable(entry: RegisteredExperienceScene, position: ExperiencePosition, state: ExperienceState): boolean {
  const { event } = entry.scene;
  return (entry.mode === 'preparation' || event.id === position.stepId) &&
    experienceWindowOpen(entry.at, position, state) && state.meets(event.when) &&
    (!(event.once ?? true) || !state.experienced(event.id));
}

/** Required actions take precedence over preparation when the same actor can do both. */
export function findExperienceScene(entries: readonly RegisteredExperienceScene[], position: ExperiencePosition,
  life: ExperienceState, signal: ExperienceSignal): RegisteredExperienceScene | undefined {
  const matches = (entry: RegisteredExperienceScene) =>
    sceneAvailable(entry, position, life) && matchesExperienceTrigger(entry.scene.trigger, signal);
  return entries.find(entry => entry.mode === 'required' && matches(entry)) ?? entries.find(matches);
}

export type ExperienceStart =
  | { kind: 'started'; dialogue: SceneDialogue; awaitsChoice: boolean }
  | { kind: 'handoff-blocked'; dialogue: SceneDialogue }
  | { kind: 'unavailable' };

/** Recheck after a phone view closes. A failed handoff leaves the event and story step available. */
export function beginExperienceScene(entry: RegisteredExperienceScene, position: ExperiencePosition,
  life: Pick<LifeEventDirector, 'state' | 'pending' | 'meetsConditions' | 'begin'>,
  assets: HandoffAssets, origin: { areaId: string; interactionId?: string; speaker?: string }): ExperienceStart {
  const { event, handoff } = entry.scene;
  if (life.pending || !sceneAvailable(entry, position, life.state) ||
      !life.meetsConditions(event.id)) return { kind: 'unavailable' };
  if (handoff) {
    // Transfers commit in their own one-time scene so closing a choice cannot repeat a give or receive.
    if ((event.choices?.length ?? 0) > 0 || event.once === false) {
      throw new Error(`Experience handoff requires a one-time scene without choices: ${event.id}`);
    }
    if (!applyExperienceHandoff(assets, handoff).ok) {
      return { kind: 'handoff-blocked', dialogue: { speaker: event.speaker, lines: [...handoff.unavailable] } };
    }
  }
  const dialogue = life.begin(event.id, { ...origin, choiceIds: entry.scene.choiceIds });
  return dialogue ? { kind: 'started', dialogue, awaitsChoice: Boolean(life.pending) } : { kind: 'unavailable' };
}

export function activeExperiencePlacements(placements: readonly ExperiencePlacement[], position: ExperiencePosition,
  state: Pick<LifeState, 'meets'>): ExperiencePlacement[] {
  return placements.filter(placement => experienceWindowOpen(placement.at, position, state));
}

/** Install a step's temporary actors and props. The caller restores them before changing steps. */
export function installExperiencePlacements(world: Pick<World, 'areas'>,
  placements: readonly ExperiencePlacement[]): () => void {
  const originals = new Map<string, AreaRuntime>();
  const replacements = new Map<string, AreaRuntime>();
  for (const placement of placements) {
    const { areaId, interaction, object, removeInteractionIds, removeObjectKinds } = placement;
    const area = replacements.get(areaId) ?? world.areas.get(areaId);
    if (!area) throw new Error(`Unknown experience area: ${areaId}`);
    if (!originals.has(areaId)) originals.set(areaId, area);
    // Removal happens first, so a placement can replace someone with a new version of the same id.
    // 実行時にだけ足された人物（教室の空席に座る生徒など）は引き継がず、部屋の定義から作り直す。
    const base = area.def.interactions;
    const kept = removeInteractionIds?.length
      ? base.filter(item => !removeInteractionIds.includes(item.id)) : base;
    const keptObjects = removeObjectKinds?.length
      ? area.objects.filter(item => !removeObjectKinds.includes(item.kind)) : area.objects;
    if ((interaction && kept.some(item => item.id === interaction.id)) ||
        (object && keptObjects.some(item => item.id === object.id))) {
      throw new Error(`Duplicate experience placement in ${areaId}: ${interaction?.id ?? object?.id}`);
    }
    replacements.set(areaId, toRuntime({
      ...area.def,
      interactions: interaction ? [...kept, interaction] : kept,
      objects: object ? [...keptObjects, object] : keptObjects,
    }));
  }
  for (const [areaId, area] of replacements) world.areas.set(areaId, area);
  return () => {
    for (const [areaId, area] of originals) {
      if (world.areas.get(areaId) === replacements.get(areaId)) world.areas.set(areaId, area);
    }
  };
}
