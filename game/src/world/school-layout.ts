/** Shared tile positions for the school plan and its temporary story actors. */
export const SCHOOL_CLASSROOM = {
  width: 22, height: 18,
  frontDoor: { x: 4, y: 17, w: 2 },
  rearDoor: { x: 18, y: 17, w: 2 },
  teacherDesk: { x: 2, y: 7, w: 1, h: 2 },
  teacher: { x: 3, y: 5 },
  classmate: { x: 11, y: 6 },
  ownSeat: { x: 11, y: 9, facing: 'left' as const },
  examDesk: { x: 6, y: 9 },
  examSeat: { x: 7, y: 9, facing: 'left' as const },
} as const;

export const SCHOOL_HALL = {
  width: 78, height: 18, upperHeight: 9, hallBottom: 8,
  entryDoor: { x: 37, y: 17, w: 2 },
  classList: { x: 35, y: 11, w: 4 },
  reception: { x: 40, y: 15, facing: 'left' as const },
  stairsUpX: 75, stairsDownX: 70, stairLandingX: 73,
  lobbyLeft: 31, lobbyRight: 45,
} as const;

/** Three class blocks share one assembly hall, with the protagonist's class in the middle. */
export const SCHOOL_GYM = {
  width: 42, height: 32,
  entry: { x: 4, y: 2, facing: 'down' as const },
  ownSeat: { x: 21, y: 16, facing: 'down' as const },
  classColumns: [[17, 19, 21, 23], [5, 7, 9, 11], [29, 31, 33, 35]],
  rows: [7, 10, 13, 16, 19, 22],
  stage: { x: 3, y: 27, w: 36, h: 3 },
} as const;

/** The corridor uses the same classroom bay width as the rooms it connects. */
export function schoolClassDoorX(section: number, rear = false): number {
  return 1 + (section - 1) * SCHOOL_CLASSROOM.width
    + (rear ? SCHOOL_CLASSROOM.rearDoor.x : SCHOOL_CLASSROOM.frontDoor.x);
}

/** Separate destinations keep the legacy admission/classroom contract unambiguous. */
export const HIGH_SCHOOL_LOCATIONS = {
  classroom: { areaId: 'high-school-interior', ...SCHOOL_CLASSROOM.classmate },
  sports: { areaId: 'high-school-gym-interior', x: 8, y: 3 },
  culture: { areaId: 'high-school-activities-interior', x: 9, y: 8 },
  study: { areaId: 'high-school-library-interior', x: 11, y: 10 },
  career: { areaId: 'high-school-career-interior', x: 11, y: 5 },
  music: { areaId: 'high-school-music-interior', x: 11, y: 6 },
  art: { areaId: 'high-school-art-interior', x: 11, y: 10 },
} as const;
