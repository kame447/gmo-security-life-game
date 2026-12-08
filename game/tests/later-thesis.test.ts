import { describe, expect, it } from 'vitest';
import { LifeState } from '../src/events/life-state';
import { storyExperienceEvents } from '../src/story/events';
import { bindWorkHistory } from '../src/story/experience/work-history';

const text = (lines: readonly unknown[]) => lines.map(line => typeof line === 'string' ? line : (line as { text: string }).text).join('\n');
function mentorIntro(choiceId?: string) {
  const life = new LifeState();
  if (choiceId) life.record('story.univ.thesis', choiceId);
  const bound = bindWorkHistory(storyExperienceEvents(life), life);
  return text(bound.find(event => event.id === 'story.work.mentor')!.intro);
}

describe('first mentoring talk recalls the final project', () => {
  it.each([
    ['deep', '資料の出典'], ['team', 'アオイと原稿を読み合った'],
    ['test-drawing', '自分で歩いて直した'], ['show-drawing', 'アオイにマップを歩いてもらった'],
    ['clarify-handoff', '手順を読み直して図にした'], ['share-handoff', '同僚とメモを見ながら直した'],
  ])('%s', (choiceId, phrase) => {
    const intro = mentorIntro(choiceId);
    expect(intro).toContain(phrase);
    expect(intro).toContain('配属から3年');
  });

  it('adds nothing without a recorded final project choice', () => {
    expect(mentorIntro()).not.toContain('思い出した');
  });
});
