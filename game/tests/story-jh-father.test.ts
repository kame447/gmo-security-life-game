import { expect, it } from 'vitest';
import { JH_FATHER_BIKE, JH_FATHER_BIKE_ID } from '../src/story/experience/jh-father';

it('defines one repeat-protected daily event for talking to the father in junior high', () => {
  expect(JH_FATHER_BIKE).toMatchObject({
    stageIds: ['junior-high'], areaId: 'home-family-interior', eventKey: 'home.father',
    event: { id: JH_FATHER_BIKE_ID, category: 'daily', trigger: { eventKey: JH_FATHER_BIKE_ID }, once: true },
  });
});

it('records one small ability gain and distinct memories with the father, and allows postponing', () => {
  const [tires, light, later] = JH_FATHER_BIKE.event.choices;
  expect(tires).toMatchObject({ id: 'check-tires', effects: [
    { kind: 'ability', ability: 'living', gain: 'small' },
    { kind: 'relationship', personId: 'family.father', gain: 'small', memory: { id: 'jh.father.bike-tires' } },
  ] });
  expect(light).toMatchObject({ id: 'check-light', effects: [
    { kind: 'ability', ability: 'communication', gain: 'small' },
    { kind: 'relationship', personId: 'family.father', gain: 'small', memory: { id: 'jh.father.bike-light' } },
  ] });
  for (const choice of JH_FATHER_BIKE.event.choices) {
    expect(choice).not.toHaveProperty('check');
    expect(choice).not.toHaveProperty('score');
  }
  expect(later).toMatchObject({ id: 'later', defer: true });
  expect(later).not.toHaveProperty('effects');
  expect(later).not.toHaveProperty('memory');
});
