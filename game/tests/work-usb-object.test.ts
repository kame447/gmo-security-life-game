import { describe, expect, it } from 'vitest';
import { LifeState } from '../src/events/life-state';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { activeExperiencePlacements, installExperiencePlacements } from '../src/story/experience/registry';
import { WORK_USB_OBJECT, WORK_USB_PICKUP } from '../src/story/experience/work-followups';
import { buildWorld } from '../src/world';

const position = { stageId: 'work', stepId: 'story.work.usb' };
const drop = (life: LifeState) => activeExperiencePlacements(STORY_EXPERIENCES.placements, position as never, life)
  .filter(item => item.object?.kind === 'office-usb-drop');

describe('work USB drop object', () => {
  it('is drawn at the examinable tile until the USB is picked up', () => {
    const life = new LifeState();
    const [placement] = drop(life);
    expect(placement.object).toMatchObject({ x: WORK_USB_OBJECT.x, y: WORK_USB_OBJECT.y, solid: false });
    const world = buildWorld();
    const restore = installExperiencePlacements(world, activeExperiencePlacements(STORY_EXPERIENCES.placements, position as never, life));
    const area = world.areas.get('office-interior')!;
    expect(area.objects.some(o => o.kind === 'office-usb-drop')).toBe(true);
    expect(area.interactionAt.get(WORK_USB_OBJECT.y * area.width + WORK_USB_OBJECT.x)?.eventKey).toBe(WORK_USB_OBJECT.eventKey);
    restore();
    expect(world.areas.get('office-interior')!.objects.some(o => o.kind === 'office-usb-drop')).toBe(false);
    life.record(WORK_USB_PICKUP.event.id, null);
    expect(drop(life)).toEqual([]);
  });
});
