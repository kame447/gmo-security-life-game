/** 暫定値。既存の幸福度評価は story/score.ts の SCORE_TUNING が管理する。 */
export const LIFE_TUNING = {
  ability: { initial: 0, maximum: 30 },
  growth: { small: 1, medium: 2, large: 3 },
  relationship: { unmet: 0, met: 1, familiar: 3, close: 6, trusted: 10 },
  check: {
    minimum: 5,
    maximum: 95,
    base: { challenging: 35, standard: 45, approachable: 55 },
    abilityWeight: { main: 3, supporting: 1 },
    abilityMaximum: 35,
    helpBonus: 5,
    helpMaximum: 15,
    preparation: { small: 5, large: 10 },
    preparationMaximum: 15,
    answerBonus: 4,
  },
} as const;
