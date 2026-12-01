import type { LifePerson, PersonId } from './types';

/** The same ID follows a person across different maps and stages. */
export const LIFE_PEOPLE: readonly LifePerson[] = [
  { id: 'family.mother', name: '母' },
  { id: 'school.junior-high.teacher', name: '中学の担任' },
  { id: 'school.junior-high.classmate', name: 'アオイ' },
  { id: 'town.park.friend', name: 'ハル' },
];

export function lifePerson(id: PersonId): LifePerson | undefined {
  return LIFE_PEOPLE.find(person => person.id === id);
}
