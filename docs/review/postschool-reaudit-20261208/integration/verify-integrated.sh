#!/usr/bin/env bash
set -euo pipefail
repo="${1:-/workspace/scratch/bf7ac6d24f33/gmo-postschool-integrated-check}"
cd "$repo/game"
npm run typecheck
npx vitest run \
  tests/hs-career-flow.test.ts \
  tests/hs-flow-save.test.ts \
  tests/integrated-postschool-career.test.ts \
  tests/later-life-audit.test.ts \
  tests/later-life-flow.test.ts \
  tests/later-life-save.test.ts \
  tests/later-security-consistency.test.ts \
  tests/npc-dialogue.test.ts \
  tests/playtest-feedback-20261206.test.ts \
  tests/postschool-adult-connections.test.ts \
  tests/postschool-career-handoff.test.ts \
  tests/postschool-university-connections.test.ts \
  tests/story-dialogue-voices.test.ts \
  tests/story-feature-migration.test.ts \
  tests/story-hs-slice.test.ts \
  tests/story-later-father.test.ts \
  tests/story-later-slice.test.ts \
  tests/story-result-flow.test.ts \
  tests/story-save-progression.test.ts \
  tests/story-univ-employment.test.ts \
  tests/story-univ-father.test.ts \
  tests/story-univ-slice.test.ts \
  tests/story-work-slice.test.ts \
  tests/story.test.ts \
  tests/univ-career-flow.test.ts \
  tests/work-career-continuity.test.ts \
  tests/work-history.test.ts \
  tests/work-household-continuity.test.ts \
  tests/work-life-timeline.test.ts \
  tests/work-security-response.test.ts
