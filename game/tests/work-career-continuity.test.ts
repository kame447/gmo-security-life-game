import { describe, expect, it } from 'vitest';
import { dialogReply } from '../src/events/dialog';
import { LifeEventDirector } from '../src/events/director';
import { LifeState } from '../src/events/life-state';
import { WORK_FIRST_DAY, WORK_JOB_OFFER, WORK_WELCOME_GUIDE } from '../src/story/experience/work-followups';
import { WORK_REGISTRATION } from '../src/story/experience/work-registration';
import { WORK_TIMELINE, WORK_TIMELINE_ORDER, WORK_TIMELINE_REGISTRATION } from '../src/story/experience/work-timeline';
import { experienceWindowOpen } from '../src/story/experience/registry';

describe('working-life invitations and decisions', () => {
  it('delivers recruitment before the application and the written offer before the answer', () => {
    const life = new LifeState();
    const invitation = WORK_REGISTRATION.mail.find(mail => mail.id === 'work-career-invitation')!;
    const offer = WORK_REGISTRATION.mail.find(mail => mail.id === 'work-career-written-offer')!;
    const review = { stageId: 'work', stepId: WORK_TIMELINE.careerReview };
    const answer = { stageId: 'work', stepId: WORK_JOB_OFFER.event.id };

    expect(experienceWindowOpen(invitation.at, review, life)).toBe(true);
    expect(experienceWindowOpen(invitation.at, answer, life)).toBe(false);
    expect(experienceWindowOpen(offer.at, review, life)).toBe(false);
    expect(experienceWindowOpen(offer.at, answer, life)).toBe(true);
    const order: readonly string[] = WORK_TIMELINE_ORDER;
    expect(order.indexOf(review.stepId)).toBeLessThan(order.indexOf(answer.stepId));
  });

  it.each(['role', 'life'])('keeps the %s review separate from accepting an offer after a save', choiceId => {
    const events = [...WORK_TIMELINE_REGISTRATION.events, WORK_JOB_OFFER.event];
    const life = new LifeEventDirector(events);
    expect(life.begin(WORK_TIMELINE.careerReview, { areaId: 'office-interior' })).not.toBeNull();
    const review = life.choose(choiceId)!;
    expect(review.lines.join('')).toContain('応募書類を送り');
    expect(review.lines.join('')).toContain('書面の条件を確認してから決める');
    expect(life.state.experienced(WORK_JOB_OFFER.event.id)).toBe(false);

    const restored = new LifeEventDirector(events, LifeState.from(JSON.parse(JSON.stringify(life.state.toJSON()))));
    const offer = restored.begin(WORK_JOB_OFFER.event.id, { areaId: 'neighbor-shop-cafe-interior' })!;
    const visible = offer.lines.join('\n');
    expect(visible).toContain('応募してから数週間');
    expect(visible).toContain('今の会社なら既存の取引先の担当と後輩の育成');
    expect(visible).toContain('新しい取引先');
    expect(visible).toContain('どちらも平日の9時から18時');
    expect(visible).toContain('月給は今の会社と同じ水準');
    expect(visible).toContain('一度だけで、毎月の給与には加わらない');
    expect(restored.pending?.event.choices?.map(choice => choice.id)).toEqual(['move', 'stay']);
    expect(restored.state.experienced(WORK_JOB_OFFER.event.id)).toBe(false);
  });

  it('does not put the late welcome of an old save back on the first day', () => {
    // Old saves can reach this same actor after the payroll event. Its ambient line
    // must agree with both the normal first evening and that later welcome.
    expect(WORK_WELCOME_GUIDE.lines.join('')).not.toContain('配属初日');
    const firstDay = dialogReply(WORK_FIRST_DAY.speaker, WORK_FIRST_DAY.intro).lines.join('');
    expect(firstDay).toContain('給与の手続きと午後のPCの準備');
  });
});
