import type { LifePerson, PersonId } from './types';

/** The same ID follows a person across different maps and stages. */
export const LIFE_PEOPLE: readonly LifePerson[] = [
  { id: 'family.mother', name: '母', family: true },
  { id: 'family.father', name: '父', family: true },
  { id: 'school.junior-high.teacher', name: '中学の担任' },
  { id: 'school.junior-high.classmate', name: 'アオイ' },
  { id: 'town.park.friend', name: 'ハル' },
  { id: 'school.high-school.teacher', name: '高校の担任' },
  { id: 'school.university.senior', name: '進路の先輩' },
  { id: 'school.university.teacher', name: '指導の先生' },
  { id: 'town.neighbor.cafe-master', name: 'カフェのマスター' },
  { id: 'work.office.mentor', name: '職場の先輩' },
  { id: 'work.office.junior', name: '職場の後輩' },
  { id: 'work.office.colleague', name: '職場の同期' },
  { id: 'town.bookstore.clerk', name: '本屋の店員' },
  { id: 'town.neighborhood.grandma', name: '近所のおばあさん' },
];

export function lifePerson(id: PersonId): LifePerson | undefined {
  return LIFE_PEOPLE.find(person => person.id === id);
}
