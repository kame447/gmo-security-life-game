import type { LifeState } from '../events/life-state';
import { ABILITY_LABELS, LIFE_PEOPLE, isFamilyPerson, relationshipLabel, type AbilityId } from '../life';
import { lifeChangeText } from '../life/progress';
import type { ModalPanel } from './modal-panels';
import './life-profile.css';

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

export class LifeProfilePanel implements ModalPanel {
  readonly button = element('button', '成長');
  private readonly root = element('div');
  private readonly content = element('div');
  private readonly closeButton = element('button', '閉じる');

  constructor(parent: HTMLElement, location: HTMLElement, private readonly state: LifeState, private readonly onClose: () => void) {
    this.button.id = 'btn-life-profile';
    this.button.className = 'panel';
    this.button.type = 'button';
    this.button.setAttribute('aria-label', '能力と人間関係');
    this.button.dataset.modalTrigger = 'true';
    const status = element('div');
    status.className = 'life-profile-status';
    location.before(status);
    status.append(location, this.button);

    this.root.id = 'life-profile';
    this.root.hidden = true;
    const panel = element('section');
    panel.className = 'life-profile-window panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'life-profile-title');
    const header = element('header');
    const title = element('h1', '能力と人間関係');
    title.id = 'life-profile-title';
    this.closeButton.type = 'button';
    this.closeButton.addEventListener('click', () => this.close());
    header.append(title, this.closeButton);

    this.content.className = 'life-profile-content';
    this.content.tabIndex = 0;
    this.content.setAttribute('role', 'region');
    this.content.setAttribute('aria-label', '現在の状態');
    panel.append(header, this.content);
    this.root.append(panel);
    parent.append(this.root);
  }

  get isOpen(): boolean { return !this.root.hidden; }

  open(): void {
    this.render();
    this.root.hidden = false;
    document.body.classList.add('life-profile-open');
    this.content.scrollTop = 0;
    this.closeButton.focus({ preventScroll: true });
  }

  private close(): void {
    this.root.hidden = true;
    document.body.classList.remove('life-profile-open');
    this.onClose();
  }

  handleKey(event: KeyboardEvent): void {
    if (event.code === 'Escape' || event.code === 'KeyG') {
      event.preventDefault();
      if (!event.repeat) this.close();
    } else if (event.code === 'Tab') {
      event.preventDefault();
      (document.activeElement === this.closeButton ? this.content : this.closeButton).focus();
    }
  }

  private render(): void {
    const abilities = element('section');
    const values = element('dl');
    values.className = 'life-profile-abilities';
    for (const id of Object.keys(ABILITY_LABELS) as AbilityId[]) {
      const row = element('div');
      row.append(element('dt', ABILITY_LABELS[id]), element('dd', String(this.state.ability(id))));
      values.append(row);
    }
    abilities.append(element('h2', '能力'), values);

    const people = element('section');
    people.append(element('h2', '人物との関係'));
    const list = element('ul');
    list.className = 'life-profile-people';
    for (const person of LIFE_PEOPLE) {
      const relationship = this.state.relationship(person.id);
      if (relationship.level === 'unmet' && !relationship.memories.length && !isFamilyPerson(person.id)) continue;
      const row = element('li');
      const name = element('h3', person.name);
      const level = element('span', relationshipLabel(person.id, relationship.level));
      const head = element('div');
      head.append(name, level);
      row.append(head);
      if (relationship.memories.length) {
        const memories = element('ul');
        for (const memory of relationship.memories) memories.append(element('li', memory.label));
        row.append(memories);
      }
      list.append(row);
    }
    people.append(list.childElementCount ? list : element('p', '一緒に過ごした人物がここに記録されます。'));

    const columns = element('div');
    columns.className = 'life-profile-columns';
    columns.append(abilities, people);
    this.content.replaceChildren(columns);
    const changes = this.state.changeHistory().slice(-6).reverse();
    if (changes.length) {
      const recent = element('section');
      recent.className = 'life-profile-recent';
      const details = element('ul');
      for (const change of changes) details.append(element('li', lifeChangeText(change)));
      recent.append(element('h2', '最近の変化'), details);
      this.content.append(recent);
    }
  }
}
