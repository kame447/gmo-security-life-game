import { describe, expect, it, vi } from 'vitest';
import { LifeEventDirector } from '../src/events/director';
import { renderParkChoiceContent } from '../src/story/experience/jh-park-controls';
import { JH_ORIENTATION, JH_PREPARATION } from '../src/story/experience/jh-admissions-scenes';
import { shopDom } from './fixtures/shop-review-dom';

const teacherScene = JH_PREPARATION.find(entry => entry.event.id === 'story.jh.admissions.ask-teacher')!.event;
const textOf = (el: HTMLElement): string => [el.textContent ?? '', ...Array.from(el.children).map(c => textOf(c as HTMLElement))].join('\n');
const btn = (view: HTMLElement, label: string) => {
  const found = Array.from(view.querySelectorAll<HTMLButtonElement>('button')).find(b => b.textContent === label);
  if (!found) throw new Error(`Missing ${label}`);
  return found;
};
function setup() {
  const { document } = shopDom();
  (globalThis as { document?: unknown }).document = document;
  const view = document.createElement('div') as unknown as HTMLElement;
  const choose = vi.fn();
  const handled = renderParkChoiceContent(view, { event: teacherScene, areaId: 'a', interactionId: 'b' }, choose);
  return { view, choose, handled };
}

describe('desk practice sheet', () => {
  it('is announced to the class by the teacher, and the desk scene has no teacher speech', () => {
    expect(JSON.stringify(JH_ORIENTATION.intro)).toContain('教卓から取っていってね');
    expect(JSON.stringify(teacherScene)).not.toContain('"voice":"character"');
    expect(teacherScene.speaker).not.toBe('担任の先生');
    expect(teacherScene.choices?.map(choice => choice.id)).toEqual(['evidence', 'diagram', 'leave']);
  });

  it('solves by calculation, grades each step, and finishes as evidence', () => {
    const { view, choose, handled } = setup();
    expect(handled).toBe(true);
    btn(view, '計算で解く').click();
    btn(view, '20人').click();
    expect(textOf(view)).toContain('正解');
    expect(choose).not.toHaveBeenCalled();
    btn(view, '次の問題へ').click();
    btn(view, '25％').click();
    expect(textOf(view)).toContain('解き方の例');
    btn(view, 'このプリントを終える').click();
    btn(view, 'このプリントを終える').click();
    expect(choose).toHaveBeenCalledTimes(1);
    expect(choose).toHaveBeenCalledWith('evidence');
  });

  it('solves by diagram, and a wrong answer still shows the worked example and finishes the same way', () => {
    const { view, choose } = setup();
    btn(view, '図で解く').click();
    btn(view, '5区画').click();
    expect(textOf(view)).toContain('おしい');
    expect(textOf(view)).toContain('80÷20＝4');
    btn(view, '次の問題へ').click();
    btn(view, '10％').click();
    expect(textOf(view)).toContain('おしい');
    btn(view, 'このプリントを終える').click();
    expect(choose).toHaveBeenCalledWith('diagram');
  });

  it('leaves the sheet unfinished with leave, and can start again after closing midway without a reward', () => {
    const director = new LifeEventDirector([teacherScene]);
    const before = director.state.toJSON();
    director.begin(teacherScene.id, { areaId: 'a' });
    expect(director.pending?.event.id).toBe(teacherScene.id);
    director.cancel();
    expect(director.state.toJSON()).toEqual(before);
    director.begin(teacherScene.id, { areaId: 'a' });
    expect(director.choose('leave')?.deferred).toBe(true);
    expect(director.state.toJSON()).toEqual(before);
    director.begin(teacherScene.id, { areaId: 'a' });
    director.choose('evidence');
    expect(director.state.experienced(teacherScene.id)).toBe(true);
    expect(director.state.ability('study')).toBeGreaterThan(0);
  });

  it('lets the back button return to the method choice before answering', () => {
    const { view } = setup();
    btn(view, '図で解く').click();
    btn(view, '方法を選びなおす').click();
    expect(btn(view, '計算で解く')).toBeTruthy();
  });
});
