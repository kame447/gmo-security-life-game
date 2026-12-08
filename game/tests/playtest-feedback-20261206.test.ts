import { describe, expect, it } from 'vitest';
import { PLAYER_NAME_MAX_LENGTH, personalize, sanitizePlayerName, setPlayerName } from '../src/core/player-name';
import { CHAT_LIFE_CONTENT } from '../src/data/chat-prototype';
import { ChatModel, setChatReplyStage } from '../src/phone/chat/model';
import { CHAT_SELF } from '../src/phone/chat/types';
import { ANYWHERE_DELAY_MAX_SECONDS, STORY_STAGES } from '../src/story/config';
import { STORY_EXPERIENCE_EVALUATION } from '../src/story/events';
import { STORY_EXPERIENCES } from '../src/story/experience/integration';
import { LIFE_CHANGES_REGISTRATION } from '../src/story/experience/life-changes';
import { activeExperiencePlacements, installExperiencePlacements } from '../src/story/experience/registry';
import { OPTIONAL_STORY_EVENTS } from '../src/story/optional';
import { evaluateLife, securitySeverity, voluntaryCostYen, type StoryChoiceDef } from '../src/story/score';
import { securityReport } from '../src/story/security-report';
import { parseStorySave, newStoryState } from '../src/story/state';
import { buildWorld } from '../src/world';
import type { LifeCondition } from '../src/events/life-events';

describe('player name', () => {
  it('removes control, bidi and markup characters, normalizes and limits the length', () => {
    expect(sanitizePlayerName('  たろう  ')).toBe('たろう');
    expect(sanitizePlayerName('<img src=x onerror=alert(1)>')).toBe('img src=');
    expect(sanitizePlayerName('a‮b\u0000c​d')).toBe('abcd');
    expect(sanitizePlayerName('ＡＢＣ')).toBe('ABC');
    expect(sanitizePlayerName('{{name}}')).toBe('name');
    expect(Array.from(sanitizePlayerName('あいうえおかきくけこ'))).toHaveLength(PLAYER_NAME_MAX_LENGTH);
    expect(sanitizePlayerName(42)).toBe('');
  });

  it('replaces the token in lines and falls back to あなた', () => {
    setPlayerName('');
    expect(personalize('おはよう、{{name}}。')).toBe('おはよう、あなた。');
    setPlayerName('ハナ<b>');
    expect(personalize('{{name}}さん')).toBe('ハナbさん');
    setPlayerName('');
  });

  it('keeps only a sanitized name in the story save', () => {
    const saved = { ...newStoryState(), playerName: 'ミ‮カ<' };
    expect(parseStorySave(saved)?.playerName).toBe('ミカ');
    expect(parseStorySave({ ...newStoryState(), playerName: '\u0000' })).not.toHaveProperty('playerName');
  });
});

describe('money', () => {
  it('treats only voluntary spending as something the balance must cover', () => {
    expect(voluntaryCostYen({ id: 'a', label: '', result: [], score: { moneyYen: -2_000, growth: 1 } } as StoryChoiceDef)).toBe(2_000);
    expect(voluntaryCostYen({ id: 'b', label: '', result: [], score: { moneyYen: -50_000, damage: true } } as StoryChoiceDef)).toBe(0);
    expect(voluntaryCostYen({ id: 'c', label: '', result: [], score: { moneyYen: 80_000 } } as StoryChoiceDef)).toBe(0);
  });

  it('offers ways to earn and to spend money after junior high', () => {
    for (const stage of ['high-school', 'university', 'work', 'later']) {
      const events = OPTIONAL_STORY_EVENTS.filter(item => item.stageIds.includes(stage)).flatMap(item => item.event.choices ?? []) as StoryChoiceDef[];
      expect(events.some(choice => (choice.score?.moneyYen ?? 0) < 0), stage).toBe(true);
    }
    for (const stage of ['high-school', 'university']) {
      const events = OPTIONAL_STORY_EVENTS.filter(item => item.stageIds.includes(stage)).flatMap(item => item.event.choices ?? []) as StoryChoiceDef[];
      expect(events.some(choice => (choice.score?.moneyYen ?? 0) > 0), stage).toBe(true);
    }
  });
});

describe('security scoring', () => {
  it('weights a serious mistake more than a minor one', () => {
    const serious = evaluateLife({ 'story.work.account-sale': 'send', 'story.hs.trip-photo': 'ask' }, 0, STORY_EXPERIENCE_EVALUATION);
    const minor = evaluateLife({ 'story.work.account-sale': 'check', 'story.hs.trip-photo': 'leave' }, 0, STORY_EXPERIENCE_EVALUATION);
    expect(securitySeverity('story.work.account-sale')).toBe(3);
    expect(securitySeverity('story.hs.trip-photo')).toBe(1);
    expect(serious.severeRisks).toBe(1);
    expect(serious.security.total).toBeLessThan(minor.security.total);
  });

  it('builds a verdict card with a lesson for security choices only', () => {
    const event = STORY_EXPERIENCE_EVALUATION.find(item => item.id === 'story.univ.free-wifi')!;
    const report = securityReport(event, event.choices!.find(choice => choice.id === 'login')!);
    expect(report).toMatchObject({ verdict: 'risky', severity: 3 });
    expect(report?.lesson).toMatch(/http/);
    const daily = STORY_EXPERIENCE_EVALUATION.find(item => item.category === 'daily' && item.choices?.length)!;
    expect(securityReport(daily, daily.choices![0])).toBeUndefined();
  });
});

describe('pacing', () => {
  it('caps the wait before events that start anywhere', () => {
    for (const stage of [...STORY_STAGES, ...STORY_EXPERIENCES.layout.stages]) {
      for (const step of stage.steps) {
        if (step.trigger.kind === 'anywhere') expect(step.trigger.afterSeconds, step.eventId).toBeLessThanOrEqual(ANYWHERE_DELAY_MAX_SECONDS);
      }
    }
  });
});

describe('phone friends', () => {
  it('keep replying after the fixed replies, with lines that match the stage', () => {
    const chat = new ChatModel(CHAT_LIFE_CONTENT);
    expect(chat.ensureThread('aoi', { id: 'school.junior-high.classmate', name: 'アオイ', icon: 'friend' })).toBe(true);
    setChatReplyStage('work');
    const texts: string[] = [];
    for (let i = 0; i < 6; i++) {
      expect(chat.sendMessage('aoi', `メッセージ${i}`, 1_000 + i).ok).toBe(true);
      chat.advance(10_000, 2_000 + i);
    }
    for (const message of chat.messages('aoi')) if (message.from !== CHAT_SELF) texts.push(message.text);
    expect(texts.length).toBe(6);
    expect(texts.join()).not.toMatch(/授業|学校/u);
    setChatReplyStage(undefined);
  });
});

describe('life changes in the town', () => {
  const meetsOnly = (...chosen: [string, string][]) => ({
    meets: (conditions?: readonly LifeCondition[]) => (conditions ?? []).every(condition =>
      condition.kind === 'chose' && chosen.some(([eventId, choiceId]) => eventId === condition.eventId && choiceId === condition.choiceId)),
  });

  it('puts the spouse at home only after marrying, at the place the player lives', () => {
    const placements = LIFE_CHANGES_REGISTRATION.placements;
    const position = { stageId: 'later', stepId: undefined };
    expect(activeExperiencePlacements(placements, position, meetsOnly()).filter(p => p.interaction?.id === 'later-partner')).toHaveLength(0);
    const alone = activeExperiencePlacements(placements, position, meetsOnly(['story.work.partner', 'marry'], ['story.univ.living', 'alone']));
    expect(alone.filter(p => p.interaction?.id === 'later-partner').map(p => p.areaId)).toEqual(['neighbor-home-interior']);
  });

  it('moves the new workplace to 3F, retains the former team on 2F and shows the care helper', () => {
    const world = buildWorld();
    const placements = activeExperiencePlacements(LIFE_CHANGES_REGISTRATION.placements, { stageId: 'later', stepId: 'story.later.retire' },
      meetsOnly(['story.work.job-offer', 'move'], ['story.later.parents', 'service']));
    const restore = installExperiencePlacements(world, placements);
    const office = world.areas.get('office-interior')!;
    expect(office.interactions.find(item => item.id === 'office-mentor')?.eventKey).toBe('office.former.mentor');
    const newOffice = world.areas.get('office-floor-3')!;
    expect(newOffice.interactions.find(item => item.id === 'office-transfer-supervisor')?.name).toBe('今の職場の上司');
    expect(newOffice.interactions.find(item => item.id === 'office-transfer-supervisor')?.eventKey).toBe('office.mentor');
    expect(office.interactions.filter(item => item.id === 'office-mentor')).toHaveLength(1);
    const home = world.areas.get('home-family-interior')!;
    expect(home.interactions.some(item => item.id === 'later-care-helper')).toBe(true);
    expect(home.interactions.find(item => item.id === 'home-mother')?.lines.join()).toMatch(/ヘルパー/);
    expect(newOffice.interactions.find(item => item.id === 'office-transfer-colleague')?.lines.join()).not.toContain('転職してきたんだよね');
    restore();
    expect(world.areas.get('office-interior')!.interactions.find(item => item.id === 'office-mentor')?.name).toBe('先輩');
  });

  it('ends the visible care visit while keeping the agreed support in the mother’s dialogue', () => {
    const world = buildWorld();
    const placements = activeExperiencePlacements(LIFE_CHANGES_REGISTRATION.placements,
      { stageId: 'later', stepId: 'story.later.reunion' }, meetsOnly(['story.later.parents', 'community-support']));
    const restore = installExperiencePlacements(world, placements);
    const home = world.areas.get('home-family-interior')!;
    expect(home.interactions.some(item => item.id === 'later-care-helper')).toBe(false);
    expect(home.interactions.find(item => item.id === 'home-mother')?.lines.join()).toContain('決めた日に');
    restore();
  });
});
