import { describe, expect, it } from 'vitest';
import { dialogLineSource, dialogReply } from '../src/events/dialog';
import { HS_CAREER } from '../src/story/experience/hs-career';
import { univCareerBriefing, univJobApplication, UNIV_CAREER_CONSULTATION } from '../src/story/experience/univ-career';
import { univEntrance } from '../src/story/experience/univ-daily';
import { UNIV_WIFI } from '../src/story/experience/univ-security';
import { WORK_PARTNER_GREETING, WORK_PARTNER } from '../src/story/experience/work-partner';
import { WORK_WELCOME, WORK_USB, WORK_MISTAKE } from '../src/story/experience/work-followups';
import type { StoryEventDef } from '../src/story/score';

function intro(event: StoryEventDef) {
  const reply = dialogReply(event.speaker, event.intro);
  return reply.lines.map((text, index) => ({
    text, ...dialogLineSource({ ...reply, speaker: reply.speaker ?? '', index }),
  }));
}

describe('event speech and narrative remain separate', () => {
  it('shows the player’s banking thought as the player rather than the cafe owner', () => {
    const lines = intro(UNIV_WIFI);
    expect(lines[0]).toMatchObject({ speaker: 'カフェのマスター', voice: 'character' });
    expect(lines[1]).toMatchObject({ speaker: '自分', voice: 'inner', text: expect.stringContaining('残高') });
  });

  it('does not make the colleague narrate the welcome party transition', () => {
    const lines = intro(WORK_WELCOME.event);
    expect(lines[0]).toMatchObject({ speaker: '同期', voice: 'character' });
    expect(lines[1]).toMatchObject({ voice: 'narration', text: expect.stringContaining('居酒屋') });
    expect(lines[2]).toMatchObject({ speaker: '同期', voice: 'character' });
  });

  it('shows the USB decision as the player’s thought', () => {
    expect(intro(WORK_USB)[0]).toMatchObject({ speaker: '自分', voice: 'inner' });
  });

  it('separates the partner backstory from Aoi’s spoken greeting', () => {
    const lines = intro(WORK_PARTNER_GREETING.event);
    expect(lines[0]).toMatchObject({ voice: 'narration', text: expect.stringContaining('付き合っている') });
    expect(lines[1]).toMatchObject({ speaker: 'アオイ', voice: 'character', text: expect.stringContaining('席が空いてた') });
    expect(lines[1].text).not.toContain('紅茶の席');
    expect(intro(WORK_PARTNER.event).at(-1)?.text).toContain('二人で決めて');
  });

  it('attributes dialogue in the work mistake result to the actual mentor', () => {
    const report = WORK_MISTAKE.event.choices?.find(choice => choice.id === 'report');
    expect(report?.result[0]).toMatchObject({ voice: 'character' });
    expect(report?.result[2]).toMatchObject({ voice: 'character' });
  });

  it('keeps the career consultation action outside the teacher’s dialogue', () => {
    expect(intro(UNIV_CAREER_CONSULTATION.event)[0]).toMatchObject({ voice: 'narration' });
  });

  it('uses natural and situation-specific prompts rather than unsupported recollections', () => {
    expect(intro(HS_CAREER)[0].text).toContain('卒業後の進路');
    expect(intro(univEntrance('university'))[0].text).toContain('サークル');
    expect(intro(univCareerBriefing('university').event)[0].text).not.toContain('考えられなかった');
    expect(intro(univJobApplication('university').event)[0].text).not.toContain('内定の割合');
  });
});
