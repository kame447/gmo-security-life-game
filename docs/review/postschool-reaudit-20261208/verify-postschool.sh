#!/usr/bin/env bash
set -euo pipefail
repo_path=${1:-$(git rev-parse --show-toplevel)}
cd "$repo_path/game"
node_modules/.bin/vitest run \
  tests/local-event-review.test.ts \
  tests/memo-link-ranking.test.ts \
  tests/office-tower.test.ts \
  tests/postschool-adult-connections.test.ts \
  tests/postschool-career-handoff.test.ts \
  tests/postschool-university-connections.test.ts \
  tests/story-cutscenes.test.ts \
  tests/story-dialogue-voices.test.ts \
  tests/story-feature-migration.test.ts \
  tests/story-later-slice.test.ts \
  tests/story-required-map-goals.test.ts \
  tests/story-result-flow.test.ts \
  tests/story-save-progression.test.ts \
  tests/story-univ-employment.test.ts \
  tests/story-univ-slice.test.ts \
  tests/story-work-slice.test.ts \
  tests/story.test.ts \
  tests/univ-career-flow.test.ts
npm run build
