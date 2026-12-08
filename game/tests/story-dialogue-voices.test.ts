import { describe, expect, it } from 'vitest';
import { laterHaruGreeting } from '../src/story/experience/later-reunion';
import { LifeState } from '../src/events/life-state';
import { dialogLineSource, dialogReply } from '../src/events/dialog';
import { LATER_CHILD_GAME, LATER_NEPHEW_GAME } from '../src/story/experience/later-game';
import { LATER_FATHER_EXPERIENCE } from '../src/story/experience/later-father';
import { HS_STUDY, HS_CONSULTATION } from '../src/story/experience/hs-career-scenes';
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
    expect(lines[0]).toMatchObject({ voice: 'narration', text: expect.stringContaining('居酒屋') });
    // 部長の乾杯の挨拶と先輩の振りを挟み、最後に同期が自己紹介を促す。
    expect(lines[1]).toMatchObject({ speaker: '部長', voice: 'character', text: expect.stringContaining('歓迎会') });
    expect(lines.some(line => line.speaker === '部長' && line.text.includes('かんぱい'))).toBe(true);
    expect(lines.at(-1)).toMatchObject({ speaker: '同期', voice: 'character' });
  });

  it('shows the USB decision as the player’s thought', () => {
    expect(intro(WORK_USB)[0]).toMatchObject({ speaker: '自分', voice: 'inner' });
  });

  it('separates the partner backstory from Aoi’s spoken greeting', () => {
    const lines = intro(WORK_PARTNER_GREETING.event);
    expect(lines[0]).toMatchObject({ voice: 'narration', text: expect.stringContaining('付き合い始めてから') });
    expect(lines[1]).toMatchObject({ speaker: 'アオイ', voice: 'character', text: expect.stringContaining('席が空いてた') });
    expect(lines[1].text).not.toContain('紅茶の席');
    const partnerLines = intro(WORK_PARTNER.event);
    expect(partnerLines.filter(line => line.voice === 'character').at(-1)).toMatchObject({
      speaker: 'アオイ', text: expect.stringContaining('二人で決めて'),
    });
    expect(partnerLines.at(-1)).toMatchObject({
      voice: 'narration', text: expect.stringContaining('手持ちの範囲で上限30万円'),
    });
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

describe('further dialogue checks on different life choices', () => {
  it.each([LATER_CHILD_GAME.event, LATER_NEPHEW_GAME.event])('separates system instructions from family members in $id', event => {
    const lines = intro(event);
    expect(lines[0]).toMatchObject({ voice: 'narration' });
    expect(lines[1]).toMatchObject({ speaker: event.speaker, voice: 'character' });
    expect(lines.at(-1)).toMatchObject({ voice: 'system', speaker: 'お知らせ' });
    expect(lines.filter(line => line.voice === 'character').every(line => !line.text.includes('ウェブで「購入履歴」'))).toBe(true);
  });

  it('attributes inspection to the player, not a speaking toolbox', () => {
    const inspection = LATER_FATHER_EXPERIENCE.events.find(event => event.id.endsWith('.inspect'))!;
    expect(intro(inspection).every(line => line.speaker === '自分' && line.voice === 'inner')).toBe(true);
  });

  it('invites the player to prepare questions instead of asserting they have already been prepared', () => {
    expect(intro(HS_STUDY.event)[0].text).toContain('一緒に準備しない');
    const choice = HS_CONSULTATION.event.choices?.find(choice => choice.id === 'bring-questions');
    expect(choice?.label).toContain('質問を考えてから');
  });
});

describe('specific club routes', () => {
  it.each([
    ['sports', '運動部'], ['soccer', '運動部'], ['basketball', '運動部'],
    ['culture', '文化部'], ['drawing', '文化部'], ['music', '文化部'], ['none', '帰宅部'],
  ])('recalls only the verified club decision (%s)', (id, label) => {
    const greeting = laterHaruGreeting(LifeState.fresh(), { 'story.jh.club': id });
    expect(greeting).toContain(label + 'だった');
    expect(greeting).not.toMatch(/公園で待っていた|発表、見に行った|よくこの辺を歩いた/);
  });
});
