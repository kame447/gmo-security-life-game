/**
 * ストーリーの表示：現在の段階、お使いの一覧、目覚めの明転。
 * 進行の判断と保存は StoryDirector が持つ。
 */
import { STORY_ERRANDS, type StoryErrand } from '../story/config';
import type { StoryDirector } from '../story/director';
import { $ } from './dom';
import './story.css';
import { personalize } from '../core/player-name';

const ERRAND_ACTIONS: Readonly<Record<string, string>> = {
  school: '通学路を確認する',
  konbini: 'コンビニでノートを買う',
  park: '公園で友達に会う',
  station: '交通系ICカードを作る',
};

export function storyTasks(story: Pick<StoryDirector, 'phase' | 'errandsDone'> &
  Partial<Pick<StoryDirector, 'errandsRevealed'>>,
  errands: readonly StoryErrand[] = STORY_ERRANDS): { id: string; label: string; done: boolean }[] {
  if (story.phase !== 'errands') return [];
  const revealed = story.errandsRevealed;
  return errands.filter(errand => !revealed || revealed.includes(errand.id)).map(errand => ({
    id: errand.id,
    label: ERRAND_ACTIONS[errand.id] ?? errand.place,
    done: story.errandsDone.includes(errand.id),
  }));
}

/** Keep the life-stage/errand heading, without exposing internal progress counts. */
export function storyHudTitle(title: string): string {
  return title.replace(/（\d+\/\d+）$/, '').replace(/^(今日の予定) \d+\/\d+$/, '$1');
}

export class StoryHud {
  private readonly root = document.createElement('div');
  private readonly title = document.createElement('div');
  private readonly detail = document.createElement('div');
  private readonly help = document.createElement('div');
  private readonly tasks = document.createElement('ul');
  private readonly preparationTitle = document.createElement('div');
  private readonly optional = document.createElement('details');
  private readonly optionalSummary = document.createElement('summary');
  private readonly optionalTasks = document.createElement('ul');
  private readonly bikeButton = document.querySelector<HTMLButtonElement>('#touch [data-bike]');
  private text = '';

  constructor(private readonly story: StoryDirector, wake: boolean, private readonly helpText: () => string | undefined = () => undefined) {
    const stage = $<HTMLElement>('#stage');
    this.root.id = 'story-hud';
    this.root.className = 'panel';
    this.root.setAttribute('role', 'status');
    this.title.className = 'story-title';
    this.detail.className = 'story-detail';
    this.tasks.className = 'story-tasks';
    this.tasks.setAttribute('aria-label', '今日の予定');
    this.tasks.hidden = true;
    this.preparationTitle.className = 'story-section-title';
    this.preparationTitle.textContent = '受験準備（任意イベント）';
    this.preparationTitle.hidden = true;
    this.optional.className = 'story-optional';
    this.optional.hidden = true;
    this.optionalTasks.className = 'story-tasks';
    this.optionalTasks.setAttribute('aria-label', '日常の任意イベント');
    this.optional.append(this.optionalSummary, this.optionalTasks);
    // Keyboard interaction with the disclosure must not also trigger an in-world action.
    this.optional.addEventListener('keydown', event => event.stopPropagation());
    this.optional.addEventListener('keyup', event => event.stopPropagation());
    this.help.className = 'story-detail';
    this.help.hidden = true;
    this.root.append(this.title, this.detail, this.preparationTitle, this.tasks, this.optional, this.help);
    $<HTMLElement>('#hud').after(this.root);
    if (wake) {
      const fade = document.createElement('div');
      fade.id = 'story-fade';
      fade.setAttribute('aria-hidden', 'true');
      fade.addEventListener('animationend', () => fade.remove());
      stage.append(fade);
    }
  }

  update(): void {
    this.root.hidden = this.story.phase === 'errands' && this.story.errandsRevealed?.length === 0;
    const status = this.story.status();
    const highSchoolPreparation = this.story.highSchoolPreparationTasks;
    const preparation = highSchoolPreparation.length ? highSchoolPreparation : this.story.admissionPreparationTasks;
    const tasks = preparation.length ? preparation : storyTasks(this.story);
    const optional = this.story.juniorHighOptionalTasks;
    const help = this.helpText();
    const text = JSON.stringify([status, tasks, Boolean(preparation.length), optional, help]);
    if (text !== this.text) {
      this.text = text;
      this.help.textContent = help ?? '';
      this.help.hidden = !help;
      this.title.textContent = personalize(storyHudTitle(status.title));
      this.detail.textContent = personalize(status.detail);
      this.detail.hidden = tasks.length > 0 && !preparation.length;
      this.preparationTitle.hidden = preparation.length === 0;
      if (preparation.length || optional.length) this.detail.textContent = '次の必須イベント：' + personalize(status.detail);
      this.tasks.setAttribute('aria-label', highSchoolPreparation.length ? '進路の準備（任意イベント）' : preparation.length ? '入試の準備（任意イベント）' : '今日の予定');
      this.tasks.hidden = tasks.length === 0;
      this.optional.hidden = optional.length === 0;
      if (!optional.length) this.optional.open = false;
      this.optionalSummary.textContent = `日常の任意イベント（残り ${optional.filter(task => !task.done).length} 件）`;
      const taskRow = (task: { id: string; label: string; done: boolean }) => {
        const row = document.createElement('li');
        row.dataset.errand = task.id;
        row.classList.toggle('is-done', task.done);
        row.setAttribute('aria-label', task.label + (task.done ? '：完了' : '：未完了'));
        const mark = document.createElement('span');
        mark.className = 'story-task-mark';
        mark.setAttribute('aria-hidden', 'true');
        mark.textContent = task.done ? '✓' : '□';
        const label = document.createElement('span');
        label.className = 'story-task-label';
        label.textContent = task.label;
        row.append(mark, label);
        return row;
      };
      this.tasks.replaceChildren(...tasks.map(taskRow));
      this.optionalTasks.replaceChildren(...optional.map(taskRow));
    }
    if (this.bikeButton) this.bikeButton.hidden = !this.story.canRide;
  }
}
