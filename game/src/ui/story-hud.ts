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

export class StoryHud {
  private readonly root = document.createElement('div');
  private readonly title = document.createElement('div');
  private readonly detail = document.createElement('div');
  private readonly help = document.createElement('div');
  private readonly tasks = document.createElement('ul');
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
    this.help.className = 'story-detail';
    this.help.hidden = true;
    this.root.append(this.title, this.detail, this.tasks, this.help);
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
    const help = this.helpText();
    const text = JSON.stringify([status, tasks, Boolean(preparation.length), help]);
    if (text !== this.text) {
      this.text = text;
      this.help.textContent = help ?? '';
      this.help.hidden = !help;
      this.title.textContent = personalize(status.title);
      this.detail.textContent = personalize(status.detail);
      this.detail.hidden = tasks.length > 0 && !preparation.length;
      if (preparation.length && !highSchoolPreparation.length) this.detail.textContent = '準備（任意）・志望先が決まったら担任へ';
      this.tasks.setAttribute('aria-label', preparation.length ? '進路の準備（任意）' : '今日の予定');
      this.tasks.hidden = tasks.length === 0;
      this.tasks.replaceChildren(...tasks.map(task => {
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
      }));
    }
    if (this.bikeButton) this.bikeButton.hidden = !this.story.canRide;
  }
}
