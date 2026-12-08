import { CAMPUS_PERSON_DESIGNS } from './campus-profiles';
import { OFFICE_ACTOR_DESIGNS } from './office-profiles';
import { appearanceKey, normalizeAppearance, type PlayerAppearance } from '../../core/appearance';
import { agedNpcId, agedHairColors } from '../family-aging';
import { npcParts, SEATED_NPC_SPRITES } from '../npc-sprite';
import { lookPalette, palette, stageLook, wearsSkirt } from '../player-sprite';
import type { Accessory, BodyBuild, EyeStyle, FaceShape, HairStyle, PersonPose, PersonProfile } from './types';

type Design = Omit<PersonProfile, 'identity' | 'label' | 'colors'>;
type Change = Partial<Design> & { label?: string; colors?: Record<string, string> };

const child: Design = { age: 'child', hair: 'crop', part: 1, face: 'round', eyes: 'open', build: 'regular',
  garment: 'jacket', bottom: 'pants', accessories: [], detail: 0 };
const adult: Design = { ...child, age: 'adult', face: 'oval', eyes: 'calm', garment: 'coat' };
const design = (base: Design, change: Change): Design => ({ ...base, ...change });

/** Each recipe has an authored silhouette, face, hair cut, fit and equipment. */
const BASE_DESIGNS: Readonly<Record<string, Design>> = {
  mother: design(adult, { hair: 'long', face: 'oval', eyes: 'wide', garment: 'cardigan', bottom: 'long-skirt', accessories: ['necklace'], detail: 1 }),
  father: design(adult, { hair: 'part', face: 'square', eyes: 'calm', build: 'broad', accessories: ['watch'], detail: 2 }),
  grandma: design(adult, { age: 'senior', hair: 'bun', face: 'round', eyes: 'narrow', build: 'stooped', garment: 'cardigan', bottom: 'long-skirt', accessories: ['round-glasses'], detail: 3 }),
  guard: design(adult, { age: 'senior', hair: 'crop', face: 'square', eyes: 'narrow', build: 'broad', garment: 'vest', accessories: ['cap', 'badge'], detail: 2 }),
  shopkeeper: design(adult, { hair: 'wave', face: 'round', eyes: 'calm', build: 'broad', garment: 'apron', accessories: ['watch'], detail: 1 }),
  staff: design(adult, { hair: 'part', face: 'angular', eyes: 'narrow', build: 'tall', garment: 'service', accessories: ['cap', 'badge'], detail: 0 }),
  teacher: design(adult, { hair: 'swept', face: 'oval', eyes: 'wide', build: 'slim', garment: 'cardigan', accessories: ['square-glasses'], detail: 2 }),
  clerk: design(adult, { hair: 'ponytail', face: 'round', eyes: 'open', garment: 'service', accessories: ['badge'], detail: 1 }),
  friend: design(child, { hair: 'spiky', face: 'square', eyes: 'wide', accessories: ['cap'], detail: 2 }),
  classmate: design(child, { hair: 'tied', face: 'oval', eyes: 'open', build: 'petite', garment: 'shirt', bottom: 'shorts', accessories: ['ribbon'], detail: 1 }),
  'school-student-short': design(child, { hair: 'crop', face: 'round', eyes: 'wide', garment: 'uniform', accessories: ['badge'], detail: 0 }),
  'school-student-bob': design(child, { hair: 'bob', face: 'square', eyes: 'calm', build: 'petite', garment: 'uniform', accessories: ['hairpin'], detail: 1 }),
  'school-student-tied': design(child, { hair: 'tied', face: 'oval', eyes: 'open', build: 'slim', garment: 'uniform', bottom: 'skirt', accessories: ['ribbon'], detail: 2 }),
  'hs-student': design(adult, { age: 'teen', hair: 'part', face: 'angular', eyes: 'open', build: 'slim', garment: 'blazer', accessories: ['badge'], detail: 1 }),
  'hs-student-girl': design(adult, { age: 'teen', hair: 'long', face: 'oval', eyes: 'wide', build: 'slim', garment: 'blazer', bottom: 'skirt', accessories: ['hairpin'], detail: 2 }),
  'hs-teacher': design(adult, { hair: 'part', face: 'square', eyes: 'narrow', build: 'tall', garment: 'suit', accessories: ['square-glasses', 'watch'], detail: 0 }),
  'univ-student': design(adult, { hair: 'wave', face: 'round', eyes: 'open', garment: 'shirt', accessories: ['satchel'], detail: 3 }),
  'univ-student-girl': design(adult, { hair: 'bun', face: 'angular', eyes: 'wide', build: 'slim', garment: 'cardigan', accessories: ['earrings', 'tote'], detail: 1 }),
  professor: design(adult, { age: 'senior', hair: 'swept', face: 'angular', eyes: 'narrow', build: 'tall', accessories: ['round-glasses', 'watch'], detail: 2 }),
  'office-worker': design(adult, { hair: 'part', face: 'square', eyes: 'calm', garment: 'suit', accessories: ['lanyard'], detail: 0 }),
  'office-worker-2': design(adult, { hair: 'long', face: 'oval', eyes: 'wide', build: 'slim', garment: 'suit', bottom: 'skirt', accessories: ['necklace', 'watch'], detail: 1 }),
  'office-junior': design(adult, { hair: 'spiky', face: 'round', eyes: 'open', build: 'petite', garment: 'cardigan', accessories: ['lanyard'], detail: 3 }),
  'office-senior': design(adult, { hair: 'ponytail', face: 'angular', eyes: 'calm', build: 'tall', garment: 'suit', accessories: ['earrings', 'badge'], detail: 2 }),
  'aoi-adult': design(adult, { hair: 'long', face: 'oval', eyes: 'open', build: 'slim', garment: 'cardigan', bottom: 'long-skirt', accessories: ['ribbon', 'necklace'], detail: 1 }),
  'aoi-senior': design(adult, { age: 'senior', hair: 'bun', face: 'oval', eyes: 'calm', build: 'stooped', garment: 'cardigan', bottom: 'long-skirt', accessories: ['ribbon', 'round-glasses'], detail: 1 }),
  'haru-adult': design(adult, { hair: 'spiky', face: 'square', eyes: 'wide', build: 'broad', accessories: ['watch'], detail: 2 }),
  'haru-senior': design(adult, { age: 'senior', hair: 'swept', face: 'square', eyes: 'calm', build: 'broad', garment: 'cardigan', accessories: ['square-glasses'], detail: 2 }),
};

/** Named people retain identity across venues, seated poses and story appearances. */
const ALIASES: Readonly<Record<string, string>> = {
  'school-classmate': 'aoi', 'park-friend': 'haru',
  'cafe-customer-friend': 'haru', 'neighbor-cafe-customer-friend': 'haru',
  'univ.cafe.aoi': 'aoi', 'later-partner': 'aoi', 'work-partner-aoi': 'aoi', 'univ-confession-aoi': 'aoi',
  // 主人公が女性のときの結婚相手（story/partner.ts）。
  'later-partner-haru': 'haru', 'work-partner-haru': 'haru', 'univ-confession-haru': 'haru', 'neighbor-cafe-aoi': 'aoi',
  'home-mother': 'mother', 'home-father': 'father',
  'candy-shopkeeper': 'candy-owner', 'candy-indoor-clerk': 'candy-owner',
  'school-teacher': 'junior-form-teacher', 'school-staff-room-interior-teacher': 'junior-form-teacher',
  'high-school-teacher': 'high-form-teacher', 'high-school-staff-room-interior-teacher': 'high-form-teacher',
  'school-corridor-1f-welcome-guide': 'school-classroom-2-1-speaker',
  'high-school-corridor-1f-welcome-guide': 'high-school-classroom-2-1-speaker',
  'school-gym-interior-teacher-14': 'junior-form-teacher',
  'school-gym-interior-teacher-26': 'school-classroom-2-1-speaker',
  'school-gym-interior-teacher-38': 'school-classroom-3-1-speaker',
  'high-school-gym-interior-teacher-14': 'high-form-teacher',
  'high-school-gym-interior-teacher-26': 'high-school-classroom-2-1-speaker',
  'high-school-gym-interior-teacher-38': 'high-school-classroom-3-1-speaker',
  'office-mentor': 'office-mentor', 'work-welcome-mentor': 'office-mentor',
  'univ.career.senior': 'career-adviser', 'work-career-senior': 'career-adviser',
  'work-welcome-guide': 'work-peer', 'work-welcome-colleague': 'work-peer', 'work-project-colleague': 'work-peer',
};

/** Store and story roles are designed individually, including differently dressed clerks. */
const ACTOR_DESIGNS: Readonly<Record<string, Change>> = {
  ...OFFICE_ACTOR_DESIGNS,
  ...CAMPUS_PERSON_DESIGNS,
  'office-transfer-supervisor': { age: 'senior', hair: 'part', face: 'angular', eyes: 'narrow', build: 'tall', garment: 'suit', bottom: 'pants', accessories: ['square-glasses', 'watch'], detail: 3, colors: { h: '#85807b', H: '#aaa49b', d: '#575b60', c: '#566a5b', C: '#39483e', r: '#ae785a' } },
  'office-transfer-colleague': { age: 'adult', hair: 'wave', face: 'round', eyes: 'wide', build: 'regular', garment: 'cardigan', bottom: 'pants', accessories: ['lanyard', 'hairpin'], detail: 2, colors: { h: '#684329', H: '#9a6b44', d: '#422c20', c: '#c29971', C: '#977450', r: '#628e91' } },
  'neighbor-grandma': { hair: 'bun', face: 'round', build: 'stooped', accessories: ['round-glasses', 'tote'], detail: 3 },
  'school-guard': { face: 'square', build: 'broad', accessories: ['cap', 'badge', 'watch'] },
  'candy-owner': { age: 'senior', hair: 'swept', face: 'round', eyes: 'narrow', build: 'broad', accessories: ['round-glasses'], detail: 3 },
  'greengrocer-indoor-clerk': { hair: 'crop', face: 'square', eyes: 'wide', build: 'broad', garment: 'apron', accessories: ['cap'], detail: 2, colors: { a: '#577d4e', A: '#3f5e39' } },
  'neighbor-izakaya-staff': { hair: 'spiky', face: 'angular', build: 'tall', garment: 'apron', accessories: ['badge'], detail: 1, colors: { c: '#e6d5ba', C: '#b7a88e', a: '#283f52', A: '#20303e' } },
  'junior-form-teacher': { hair: 'swept', face: 'oval', eyes: 'wide', build: 'slim', accessories: ['square-glasses', 'watch'], detail: 2 },
  'school-gym-interior-principal': { age: 'senior', hair: 'part', face: 'square', eyes: 'narrow', build: 'stooped', garment: 'suit', accessories: ['round-glasses', 'badge'], detail: 3, colors: { c: '#4d5a66', C: '#36434f', r: '#ad7149' } },
  'school-classroom-2-1-speaker': { hair: 'bob', face: 'round', eyes: 'open', build: 'petite', garment: 'cardigan', accessories: ['necklace'], detail: 1 },
  'school-classroom-3-1-speaker': { hair: 'crop', face: 'angular', eyes: 'calm', build: 'tall', garment: 'coat', accessories: ['watch'], detail: 0 },
  'story-hs-part-time-customer': { age: 'adult', hair: 'bob', face: 'oval', eyes: 'calm', build: 'regular', garment: 'cardigan', accessories: ['satchel'], detail: 1 },
  'konbini-customer-after-school': { hair: 'tied', face: 'square', eyes: 'wide', build: 'regular', garment: 'uniform', accessories: ['ribbon', 'satchel'], detail: 2 },
  'bookstore-customer-reader': { hair: 'bob', face: 'round', eyes: 'calm', build: 'petite', accessories: ['round-glasses', 'hairpin'], detail: 3 },
  'neighbor-bookstore-customer-reader': { hair: 'long', face: 'angular', eyes: 'narrow', build: 'tall', accessories: ['square-glasses', 'satchel'], detail: 0 },
  'neighbor-konbini-customer-after-school': { hair: 'ponytail', face: 'oval', eyes: 'open', build: 'slim', garment: 'uniform', accessories: ['badge'], detail: 1 },
  'candy-customer-snack': { hair: 'crop', face: 'round', eyes: 'open', build: 'petite', garment: 'overalls', bottom: 'shorts', accessories: [], detail: 1 },
  'neighbor-town-friend': { age: 'teen', hair: 'wave', face: 'angular', eyes: 'wide', build: 'tall', garment: 'jacket', accessories: ['satchel'], detail: 3 },
  'later-grandchild': { hair: 'spiky', face: 'round', eyes: 'open', build: 'petite', garment: 'overalls', bottom: 'shorts', accessories: ['cap'], detail: 0 },
  'later-game-family': { hair: 'bob', face: 'round', eyes: 'wide', build: 'petite', garment: 'shirt', bottom: 'shorts', accessories: ['hairpin'], detail: 2 },
  'konbini-clerk': { hair: 'ponytail', face: 'round', build: 'regular', garment: 'service', accessories: ['badge'], detail: 1 },
  'bookstore-indoor-clerk': { hair: 'bob', face: 'angular', eyes: 'narrow', build: 'slim', garment: 'apron', accessories: ['square-glasses'], detail: 2, colors: { a: '#497182', A: '#365365', c: '#d5c4a6', C: '#afa086' } },
  'bakery-indoor-clerk': { hair: 'bun', face: 'round', eyes: 'wide', build: 'petite', garment: 'apron', accessories: ['cap', 'badge'], detail: 3, colors: { a: '#a67155', A: '#81543c', u: '#f0e1c7', U: '#c4b59e', c: '#e9dac0' } },
  'cafe-indoor-clerk': { hair: 'part', face: 'square', eyes: 'calm', build: 'tall', garment: 'apron', accessories: ['watch'], detail: 0, colors: { a: '#4f6060', A: '#394b4b', c: '#efdfc7' } },
  'pharmacy-indoor-clerk': { hair: 'ponytail', face: 'oval', eyes: 'narrow', build: 'slim', garment: 'coat', accessories: ['square-glasses', 'badge'], detail: 2, colors: { c: '#e5e7dc', C: '#b7c6bf', L: '#f8f4e9', p: '#748d91' } },
  'neighbor-cafe-indoor-clerk': { age: 'senior', hair: 'wave', face: 'square', eyes: 'narrow', build: 'broad', garment: 'vest', accessories: ['round-glasses'], detail: 3, colors: { c: '#6a5345', C: '#483b34', v: '#6a5345', V: '#b59e73' } },
  'neighbor-bookstore-indoor-clerk': { hair: 'long', face: 'oval', eyes: 'wide', build: 'tall', garment: 'cardigan', accessories: ['round-glasses', 'necklace'], detail: 1, colors: { c: '#ac835c', C: '#805f45' } },
  'neighbor-konbini-clerk': { hair: 'crop', face: 'square', eyes: 'calm', build: 'broad', garment: 'service', accessories: ['badge', 'watch'], detail: 0 },
  'greengrocer-customer-dinner': { hair: 'tied', face: 'square', eyes: 'calm', build: 'broad', garment: 'shirt', bottom: 'pants', accessories: ['tote'], detail: 0, colors: { c: '#879d6a', C: '#64784b', p: '#776854', P: '#594b3b' } },
  'bakery-customer-bread': { hair: 'bob', face: 'round', eyes: 'open', build: 'petite', garment: 'cardigan', bottom: 'skirt', accessories: ['scarf', 'tote'], detail: 2, colors: { c: '#a7806e', C: '#805c4a', z: '#677d76', Z: '#4f625a' } },
  'pharmacy-customer-care': { hair: 'part', face: 'oval', eyes: 'narrow', build: 'stooped', garment: 'coat', accessories: ['cane'], detail: 1, colors: { c: '#837668', C: '#62574d' } },
  'cafe-customer-reader': { hair: 'bun', face: 'round', eyes: 'narrow', build: 'stooped', accessories: ['round-glasses', 'necklace'], detail: 3 },
  'neighbor-cafe-customer-reader': { hair: 'bob', face: 'square', eyes: 'calm', build: 'regular', accessories: ['square-glasses', 'scarf'], detail: 0 },
  'station-staff': { hair: 'part', face: 'angular', build: 'tall', accessories: ['cap', 'badge'], detail: 0 },
  'neighbor-station-staff': { hair: 'crop', face: 'round', eyes: 'wide', build: 'broad', accessories: ['cap', 'badge', 'watch'], detail: 2 },
  'high-form-teacher': { hair: 'part', face: 'square', eyes: 'narrow', build: 'tall', accessories: ['square-glasses', 'watch'], detail: 0 },
  'high-school-gym-interior-principal': { age: 'senior', hair: 'swept', face: 'angular', eyes: 'calm', build: 'broad', accessories: ['round-glasses', 'badge'], detail: 3 },
  'high-school-classroom-2-1-speaker': { hair: 'ponytail', face: 'oval', eyes: 'wide', build: 'slim', accessories: ['earrings', 'watch'], detail: 1 },
  'high-school-classroom-3-1-speaker': { hair: 'crop', face: 'round', eyes: 'open', build: 'regular', garment: 'cardigan', accessories: ['square-glasses'], detail: 2 },
  'jh-admissions-receptionist': { hair: 'bob', face: 'square', eyes: 'calm', build: 'petite', garment: 'suit', accessories: ['badge', 'necklace'], detail: 1 },
  'jh-admissions-receptionist-no-ticket': { hair: 'bob', face: 'round', eyes: 'calm', build: 'petite', garment: 'suit', accessories: ['badge', 'necklace'], detail: 1 },
  'high-school-classmate': { hair: 'long', face: 'oval', eyes: 'wide', build: 'slim', accessories: ['hairpin'], detail: 2 },
  'high-school-clubmate': { hair: 'spiky', face: 'square', eyes: 'open', build: 'broad', accessories: ['satchel'], detail: 3 },
  shiori: { hair: 'long', face: 'angular', eyes: 'calm', build: 'slim', accessories: ['square-glasses', 'hairpin'], detail: 1 },
  mio: { hair: 'tied', face: 'round', eyes: 'wide', build: 'petite', accessories: ['ribbon', 'satchel'], detail: 2 },
  nagi: { hair: 'spiky', face: 'square', eyes: 'open', build: 'tall', accessories: ['watch'], detail: 3 },
  'university-professor': { hair: 'swept', face: 'angular', eyes: 'narrow', build: 'tall', accessories: ['round-glasses', 'watch'], detail: 2 },
  'university-classmate': { hair: 'bun', face: 'angular', eyes: 'wide', build: 'slim', accessories: ['earrings', 'tote'], detail: 1 },
  'university-circlemate': { hair: 'wave', face: 'round', eyes: 'open', build: 'regular', accessories: ['satchel'], detail: 3 },
  'office-colleague': { hair: 'part', face: 'square', eyes: 'calm', build: 'regular', accessories: ['lanyard'], detail: 0 },
  'office-mentor': { hair: 'ponytail', face: 'angular', eyes: 'calm', build: 'tall', accessories: ['earrings', 'badge'], detail: 2 },
  'career-adviser': { hair: 'long', face: 'oval', eyes: 'wide', build: 'slim', accessories: ['necklace', 'watch'], detail: 1 },
  'work-peer': { hair: 'bob', face: 'round', eyes: 'open', build: 'petite', bottom: 'pants', accessories: ['lanyard', 'hairpin'], detail: 3 },
  'work-welcome-manager': { age: 'senior', hair: 'part', face: 'square', eyes: 'narrow', build: 'broad', accessories: ['square-glasses', 'watch'], detail: 2 },
  'work-information-systems': { hair: 'wave', face: 'angular', eyes: 'calm', build: 'slim', garment: 'shirt', accessories: ['square-glasses', 'lanyard'], detail: 1 },
  'work-office-junior': { hair: 'spiky', face: 'round', eyes: 'open', build: 'petite', accessories: ['lanyard'], detail: 3 },
  'later-care-helper': { hair: 'ponytail', face: 'round', eyes: 'wide', build: 'regular', garment: 'apron', accessories: ['badge', 'watch'], detail: 1, colors: { c: '#dfc59f', C: '#b29875', a: '#86a5a1', A: '#648580' } },
  'journey-town-main-21': { hair: 'part', face: 'square', eyes: 'narrow', build: 'tall', accessories: ['square-glasses', 'satchel'], detail: 0 },
  'journey-town-main-22': { hair: 'bob', face: 'round', eyes: 'wide', build: 'petite', accessories: ['hairpin', 'satchel'], detail: 3 },
  'journey-town-main-23': { hair: 'spiky', face: 'angular', eyes: 'open', build: 'slim', accessories: ['cap', 'satchel'], detail: 1 },
  'journey-town-main-24': { hair: 'long', face: 'oval', eyes: 'calm', build: 'regular', garment: 'cardigan', accessories: ['tote'], detail: 2 },
  'journey-town-main-25': { hair: 'bun', face: 'square', eyes: 'narrow', build: 'petite', accessories: ['cane', 'scarf'], detail: 0 },
  'journey-town-main-26': { hair: 'wave', face: 'round', eyes: 'wide', build: 'broad', garment: 'jacket', accessories: ['watch'], detail: 3 },
  'journey-town-neighbor-21': { hair: 'ponytail', face: 'angular', eyes: 'calm', build: 'slim', accessories: ['round-glasses', 'tote'], detail: 1 },
  'journey-town-neighbor-22': { hair: 'tied', face: 'oval', eyes: 'open', build: 'regular', accessories: ['ribbon'], detail: 2 },
  'journey-town-neighbor-23': { hair: 'crop', face: 'square', eyes: 'narrow', build: 'broad', accessories: ['satchel'], detail: 0 },
  'journey-town-neighbor-24': { hair: 'bob', face: 'round', eyes: 'wide', build: 'petite', garment: 'jacket', accessories: ['necklace'], detail: 3 },
  'journey-town-neighbor-25': { hair: 'swept', face: 'angular', eyes: 'calm', build: 'stooped', accessories: ['square-glasses', 'tote'], detail: 2 },
  'journey-town-neighbor-26': { hair: 'part', face: 'oval', eyes: 'open', build: 'tall', garment: 'coat', accessories: ['scarf'], detail: 1 },
  'ambient-town-main-0': { hair: 'ponytail', face: 'oval', eyes: 'wide', build: 'slim', garment: 'jacket', accessories: ['hairpin'], detail: 3, colors: { c: '#a07d7f', C: '#785b60', p: '#4c657b', P: '#374c60' } },
};

/** These story slots keep their event IDs while replacing the person who occupies them. */
const STORY_ROLE_DESIGNS: Readonly<Record<string, Change>> = {
  'new-office-colleague': {
    age: 'adult', hair: 'wave', part: -1, face: 'angular', eyes: 'narrow', build: 'slim',
    garment: 'blazer', bottom: 'pants', accessories: ['square-glasses', 'lanyard'], detail: 1,
    colors: { h: '#40332b', H: '#695447', d: '#2b241f', c: '#657c77', C: '#485f5b', L: '#8da29a',
      u: '#e3dbc5', U: '#b6b29c', p: '#454f60', P: '#333c4b', r: '#af7659', R: '#835742' },
  },
  'later-game-sister': {
    age: 'adult', hair: 'swept', part: -1, face: 'oval', eyes: 'calm', build: 'regular',
    garment: 'cardigan', bottom: 'long-skirt', accessories: ['earrings', 'necklace'], detail: 3,
    colors: { h: '#674b3c', H: '#947360', d: '#463329', c: '#78958a', C: '#56776d', L: '#a2b6a8',
      z: '#79636d', Z: '#594751', p: '#79636d', P: '#594751', r: '#bd9276', R: '#906d56' },
  },
};

type Student = readonly [HairStyle, FaceShape, BodyBuild, EyeStyle, Accessory, 0 | 1 | 2 | 3, (-1 | 1)?];

/**
 * Class registers, authored seat by seat. Uniform cloth is shared, people are not:
 * each tuple chooses a hair silhouette, jaw, build, eyes, accessory and small feature.
 * Preview rooms and the ceremony deliberately refer back to these same pupils.
 */
const REGISTERS: Readonly<Record<string, readonly Student[]>> = {
  '1-1': [
    ['spiky','square','petite','open','badge',0], ['bob','round','regular','calm','hairpin',1,-1],
    ['tied','oval','slim','wide','ribbon',2], ['crop','angular','tall','narrow','square-glasses',3],
    ['part','oval','broad','calm','badge',1,-1], ['bob','square','petite','wide','round-glasses',2],
    ['wave','round','slim','open','watch',3], ['long','angular','tall','calm','hairpin',0,-1],
    ['ponytail','round','regular','open','ribbon',3], ['crop','square','slim','wide','badge',2,-1],
    ['bob','oval','tall','narrow','hairpin',0], ['swept','round','broad','open','square-glasses',1],
    ['tied','square','petite','calm','ribbon',1,-1], ['long','oval','slim','wide','badge',3],
    ['swept','angular','regular','wide','hairpin',2,-1], ['bun','square','tall','open','watch',0],
    ['crop','round','broad','calm','ribbon',1,-1], ['ponytail','angular','petite','narrow','square-glasses',0],
    ['part','square','slim','wide','round-glasses',3,-1], ['wave','oval','regular','narrow','badge',2],
    ['bob','angular','broad','open','watch',1,-1], ['spiky','round','petite','calm','hairpin',0],
    ['long','square','regular','open','ribbon',2,-1], ['tied','angular','tall','wide','watch',3],
  ],
  '1-2': [
    ['bob','angular','slim','open','hairpin',2], ['ponytail','oval','petite','calm','ribbon',3,-1],
    ['part','round','tall','wide','badge',0], ['wave','square','regular','calm','round-glasses',1,-1],
    ['bob','round','broad','narrow','hairpin',3], ['tied','angular','slim','wide','badge',0,-1],
    ['crop','oval','petite','open','watch',1], ['spiky','round','tall','calm','square-glasses',2],
    ['bob','square','regular','wide','ribbon',0,-1], ['long','round','slim','narrow','hairpin',1],
    ['swept','angular','broad','calm','badge',2], ['bun','oval','petite','open','round-glasses',3],
    ['tied','round','tall','wide','ribbon',2], ['part','square','slim','narrow','watch',0,-1],
    ['bun','angular','regular','wide','badge',1], ['crop','square','petite','narrow','ribbon',3,-1],
    ['long','oval','broad','open','watch',0], ['swept','round','slim','wide','hairpin',2,-1],
    ['ponytail','square','tall','calm','round-glasses',1], ['bob','oval','petite','open','badge',3,-1],
    ['spiky','angular','broad','narrow','watch',0], ['wave','round','tall','wide','ribbon',2,-1],
    ['tied','square','regular','narrow','square-glasses',3], ['part','angular','petite','open','hairpin',1,-1],
  ],
  '1-3': [
    ['tied','round','petite','wide','ribbon',3], ['wave','angular','regular','open','badge',2,-1],
    ['crop','oval','broad','narrow','square-glasses',1], ['bob','angular','tall','calm','hairpin',0,-1],
    ['ponytail','square','slim','open','ribbon',1], ['part','round','petite','calm','watch',0],
    ['spiky','angular','regular','wide','badge',3,-1], ['bob','oval','broad','open','round-glasses',2],
    ['tied','angular','tall','narrow','hairpin',2,-1], ['long','square','petite','wide','ribbon',3],
    ['swept','oval','slim','calm','badge',0], ['bun','round','regular','open','hairpin',1,-1],
    ['wave','square','tall','wide','watch',0], ['crop','round','slim','narrow','square-glasses',2,-1],
    ['long','round','broad','calm','badge',1,-1], ['bun','square','slim','wide','watch',2],
    ['part','oval','regular','narrow','ribbon',3,-1], ['ponytail','round','tall','open','square-glasses',0],
    ['spiky','square','petite','wide','watch',2,-1], ['swept','angular','broad','open','hairpin',1],
    ['tied','oval','regular','narrow','badge',0,-1], ['wave','round','petite','calm','round-glasses',3],
    ['bob','square','tall','wide','watch',2,-1], ['crop','angular','slim','open','ribbon',1],
  ],
  '2-1': [
    ['long','oval','regular','calm','hairpin',3,-1], ['part','angular','tall','open','badge',1],
    ['bob','square','slim','narrow','square-glasses',0], ['tied','round','broad','wide','ribbon',2,-1],
    ['wave','oval','petite','calm','watch',2], ['crop','round','regular','wide','badge',3,-1],
    ['bob','angular','petite','open','hairpin',1], ['ponytail','oval','tall','calm','ribbon',0],
    ['swept','square','broad','narrow','round-glasses',1,-1], ['spiky','oval','slim','open','badge',0],
    ['long','round','tall','wide','hairpin',2], ['bun','square','regular','calm','ribbon',3],
    ['part','round','slim','wide','watch',3,-1], ['tied','angular','petite','narrow','badge',1],
    ['bob','oval','broad','open','square-glasses',2,-1],
  ],
  '2-2': [
    ['bob','round','tall','open','hairpin',0], ['tied','square','slim','wide','ribbon',1],
    ['wave','angular','broad','calm','badge',2,-1], ['long','oval','petite','narrow','round-glasses',3],
    ['bob','oval','regular','calm','hairpin',2,-1], ['ponytail','angular','tall','wide','ribbon',3],
    ['part','square','petite','open','watch',0], ['swept','round','slim','narrow','badge',1,-1],
    ['bob','square','broad','open','hairpin',3], ['tied','oval','regular','calm','ribbon',0,-1],
    ['crop','angular','tall','wide','square-glasses',1], ['bun','round','slim','open','badge',2],
    ['bob','angular','broad','wide','hairpin',1,-1], ['spiky','round','regular','narrow','watch',3],
    ['long','square','slim','calm','ribbon',1],
  ],
  '2-3': [
    ['ponytail','round','slim','calm','ribbon',2], ['spiky','square','tall','wide','badge',3,-1],
    ['long','angular','regular','narrow','hairpin',0], ['bob','oval','petite','open','round-glasses',1],
    ['tied','square','broad','wide','ribbon',0,-1], ['crop','round','petite','calm','watch',1],
    ['part','oval','slim','open','badge',2,-1], ['bob','round','tall','narrow','hairpin',3],
    ['bun','angular','regular','wide','ribbon',1], ['swept','square','slim','calm','square-glasses',2],
    ['wave','round','broad','open','badge',3], ['long','square','petite','narrow','hairpin',0,-1],
    ['tied','oval','tall','open','ribbon',3], ['part','angular','regular','wide','watch',1],
    ['crop','round','tall','narrow','hairpin',0,-1],
  ],
  '3-1': [
    ['swept','angular','tall','calm','badge',3], ['long','round','slim','wide','hairpin',0],
    ['bob','oval','regular','open','round-glasses',2,-1], ['tied','square','petite','narrow','ribbon',1],
    ['part','round','broad','wide','watch',0,-1], ['wave','square','regular','open','badge',3],
    ['bob','angular','slim','calm','hairpin',1,-1], ['ponytail','round','tall','wide','ribbon',2],
    ['crop','oval','petite','narrow','square-glasses',2,-1], ['bun','square','broad','calm','badge',1],
    ['bob','round','petite','open','hairpin',3], ['tied','angular','regular','wide','ribbon',0],
    ['spiky','square','slim','calm','badge',1,-1], ['long','oval','tall','narrow','watch',2],
  ],
  '3-2': [
    ['part','square','regular','open','watch',2,-1], ['bob','round','slim','wide','hairpin',3],
    ['ponytail','angular','petite','calm','ribbon',0], ['wave','oval','tall','narrow','badge',1],
    ['long','square','broad','calm','round-glasses',3], ['bob','oval','petite','wide','hairpin',0,-1],
    ['tied','round','regular','open','ribbon',1], ['spiky','angular','broad','calm','square-glasses',2],
    ['swept','round','tall','wide','badge',0,-1], ['bun','oval','slim','narrow','ribbon',3],
    ['crop','square','petite','open','watch',2], ['long','angular','regular','wide','hairpin',1,-1],
    ['bob','square','tall','calm','round-glasses',1], ['part','oval','broad','narrow','badge',0],
  ],
  '3-3': [
    ['tied','oval','broad','open','ribbon',1], ['crop','square','tall','calm','badge',2],
    ['bob','angular','regular','wide','hairpin',3,-1], ['long','round','petite','narrow','round-glasses',0],
    ['ponytail','square','regular','wide','ribbon',3], ['part','angular','slim','open','watch',0,-1],
    ['bob','round','broad','calm','hairpin',1], ['swept','oval','petite','narrow','badge',2],
    ['tied','angular','slim','calm','ribbon',0,-1], ['wave','square','tall','wide','square-glasses',1],
    ['bun','round','petite','open','hairpin',2], ['spiky','oval','regular','narrow','badge',3,-1],
    ['long','square','slim','wide','ribbon',2], ['part','round','tall','calm','watch',3],
  ],
};

function canonicalActor(actorId: string): string {
  let id = actorId.replace(/^school-preview-/, '');
  id = id.replace(/^(aoi|haru)-(adult|senior)$/, '$1');
  id = id.replace(/^high-school-classroom-1-1-/, 'high-school-interior-');
  if (id.startsWith('story.hs.arrival.academic.')) return 'shiori';
  if (id.startsWith('story.hs.arrival.applied.')) return 'mio';
  if (id.startsWith('story.hs.arrival.technical.')) return 'nagi';
  return ALIASES[id] ?? id;
}

/**
 * 名簿の生徒には男女の情報がないため、長い髪・結んだ髪・ポニーテール・お団子の生徒を女子とみなし、
 * 制服の下をスカートにする（2026-12-08 のテストプレイの指示。おかっぱ・ウェーブなどはズボン）。
 */
const SKIRT_HAIR: ReadonlySet<string> = new Set(['long', 'tied', 'ponytail', 'bun']);

function studentDesign(id: string, base: Design): { identity: string; change: Change } | undefined {
  let school = id.startsWith('high-school-') ? 'high' : 'junior';
  let room = id.match(/classroom-(\d-\d)/)?.[1] ?? (id.includes('interior') ? '1-1' : undefined);
  let index = Number(id.match(/-pupil-(\d+)$/)?.[1]);
  const hall = id.match(/corridor-(\d)f-(?:hall|welcome)-pupil-(\d+)$/);
  if (hall) { room = `${hall[1]}-2`; index = Number(hall[2]); }
  const assemblyClass = id.match(/gym-interior-class-([123])-pupil-(\d+)$/);
  if (assemblyClass) { room = `1-${assemblyClass[1]}`; index = Number(assemblyClass[2]); }
  const ceremony = id.match(/gym-interior-pupil-(\d+)-(\d+)$/);
  if (ceremony) {
    const columns = [5, 7, 9, 14, 16, 18], row = Math.max(0, (Number(ceremony[2]) - 7) / 3);
    room = `3-${Math.floor(columns.indexOf(Number(ceremony[1])) / 2) + 1}`;
    index = row * 4 + columns.indexOf(Number(ceremony[1])) % 2;
  }
  if (id.endsWith('-speaker') && room && !Number.isFinite(index) && (base.age === 'child' || base.age === 'teen')) index = 13;
  if (!id.includes('-pupil-') && !id.endsWith('-speaker')) return;
  if (!room || !Number.isInteger(index) || !REGISTERS[room]?.[index]) return;
  // The same school register survives a preview of its future classroom.
  if (id.startsWith('school-')) school = 'junior';
  const [hair, face, build, eyes, accessory, detail, part = 1] = REGISTERS[room][index];
  return { identity: `${school}-pupil-${room}-${index}`, change: { hair, face, build, eyes, detail, part,
    garment: school === 'high' ? 'blazer' : 'uniform', accessories: [accessory],
    bottom: SKIRT_HAIR.has(hair) ? 'skirt' : 'pants',
    age: school === 'high' ? 'teen' : base.age } };
}

function npcBase(spriteId: string, stage?: string): { id: string; tone?: string; colors: PersonProfile['colors'] } {
  const aged = agedNpcId(spriteId, stage), [raw, tone] = aged.split('@');
  const seated = SEATED_NPC_SPRITES[raw];
  let id = seated?.base ?? raw;
  if (id === 'aoi') id = 'classmate';
  if (id === 'haru') id = 'friend';
  return { id, tone, colors: npcParts(aged).colors };
}

export function characterProfile(spriteId: string, pose: Pick<PersonPose, 'actorId' | 'areaId' | 'stage'> = {}): PersonProfile {
  const source = npcBase(spriteId, pose.stage);
  let base = BASE_DESIGNS[source.id] ?? adult;
  const actor = canonicalActor(pose.actorId ?? spriteId.split('@')[0].replace(/-reading-seated$|-seated$/, ''));
  const student = studentDesign(actor, base);
  // Conditional placements use old sprite IDs as role markers; they are not the person's age or clothes.
  const storyRole = actor === 'office-colleague' && source.id === 'friend' ? 'new-office-colleague'
    : actor === 'later-game-family' && source.id === 'mother' ? 'later-game-sister' : undefined;
  let change = storyRole ? STORY_ROLE_DESIGNS[storyRole] : ACTOR_DESIGNS[actor] ?? student?.change ?? {};
  let identity = storyRole ?? student?.identity ?? actor;
  let legacyNpcHead: PersonProfile['legacyNpcHead'];
  if (actor === 'aoi' || actor === 'haru') {
    const family = source.id.startsWith(`${actor}-`) ? source : npcBase(actor, pose.stage);
    const familyDesign = BASE_DESIGNS[family.id] ?? base;
    const atSchool = spriteId.startsWith('school-student-') || spriteId.startsWith('hs-student');
    change = atSchool ? { ...familyDesign, garment: spriteId.startsWith('hs-') ? 'blazer' : 'uniform', bottom: actor === 'aoi' ? 'skirt' : 'pants', colors: {
      h: family.colors.h, H: family.colors.H, d: family.colors.d, r: family.colors.r, R: family.colors.R,
    } } : familyDesign;
    if (!atSchool) { base = familyDesign; source.colors = family.colors; }
    identity = actor;
    legacyNpcHead = { spriteId: family.id, cap: family.id === 'friend' && !atSchool };
  } else if (actor === 'mother' || actor === 'father') {
    legacyNpcHead = { spriteId: actor, cap: false };
  }
  const colors = { ...source.colors, ...change.colors };
  if (source.tone && change.colors) Object.assign(colors, agedHairColors(colors, source.tone));
  return { ...base, ...change, identity, legacyNpcHead, label: change.label ?? pose.actorId ?? spriteId, colors };
}

export function hasAuthoredCharacter(spriteId: string, actorId?: string): boolean {
  if (spriteId === 'cat' || spriteId === 'player') return true;
  const actor = canonicalActor(actorId ?? spriteId);
  if (['aoi', 'haru', 'mother', 'father'].includes(actor)) return true;
  const base = npcBase(spriteId).id;
  if (!actorId) return Object.hasOwn(BASE_DESIGNS, base);
  return Object.hasOwn(ACTOR_DESIGNS, actor) || !!studentDesign(actor, BASE_DESIGNS[base] ?? child);
}

export function playerProfile(input: PlayerAppearance, stage?: string): PersonProfile {
  const a = normalizeAppearance(input), look = stageLook(stage), colors = lookPalette(palette(a), look);
  const age = look.aged ? 'senior' : look.face === 2 ? 'adult' : look.face === 1 ? 'teen' : 'child';
  const garment = look.outfit === 'jh-uniform' ? 'uniform' : look.outfit === 'blazer' ? 'blazer' :
    look.outfit === 'suit' ? 'suit' : look.outfit === 'cardigan' ? 'cardigan' : look.outfit === 'casual' ? 'shirt' :
      a.outfit === 'overalls' ? 'overalls' : a.outfit === 'shirt' ? 'shirt' : 'jacket';
  return { identity: `player:${appearanceKey(a)}`, legacyAvatar: { appearance: a, stage }, label: '主人公', age,
    hair: a.hairStyle === 'bob' ? 'bob' : a.hairStyle === 'tied' ? 'tied' : 'part', part: 1,
    face: age === 'child' ? 'round' : 'oval', eyes: look.face === 2 ? 'calm' : 'open',
    build: look.aged ? 'stooped' : look.tall === 2 ? 'tall' : 'regular', garment,
    bottom: wearsSkirt(a, look) ? 'skirt' : !look.longPants && a.outfit !== 'overalls' ? 'shorts' : 'pants',
    accessories: look.outfit === 'casual' ? ['satchel'] : look.outfit === 'cardigan' ? ['cane'] :
      look.outfit === 'suit' ? ['watch'] : a.hairStyle === 'tied' ? ['ribbon'] : [],
    detail: a.outfit === 'jacket' ? 0 : a.outfit === 'shirt' ? 1 : 2, colors };
}

export const AUTHORED_PERSON_DESIGNS = Object.freeze(Object.keys(BASE_DESIGNS));
