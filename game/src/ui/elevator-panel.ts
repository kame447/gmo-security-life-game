import type { Game } from '../session/game';
import { OFFICE_FLOORS, OFFICE_LIFT_KEY, officeLiftArrival, officeLiftFloor } from '../world/office-tower';
import './elevator-panel.css';

export class ElevatorPanel {
  private readonly root = document.createElement('section');
  private readonly buttons = document.createElement('div');
  private readonly current = document.createElement('p');

  constructor(private readonly game: Game, stage: HTMLElement, private readonly onClose: () => void) {
    this.root.id = 'office-elevator-panel';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'エレベーター操作盤');
    const panel = document.createElement('div'); panel.className = 'elevator-controls';
    const title = document.createElement('h2'); title.textContent = 'エレベーター';
    this.current.className = 'elevator-current'; this.current.setAttribute('aria-live', 'polite');
    this.buttons.className = 'elevator-floors';
    const close = document.createElement('button'); close.type = 'button'; close.className = 'elevator-close';
    close.textContent = '閉じる'; close.addEventListener('click', () => this.close());
    panel.append(title, this.current, this.buttons, close); this.root.append(panel); stage.append(this.root);
  }

  get isOpen(): boolean { return !this.root.hidden; }
  canOpen(): boolean {
    return officeLiftFloor(this.game.area.def.id) !== undefined && this.game.facingInteraction()?.eventKey === OFFICE_LIFT_KEY;
  }

  open(): void {
    const floor = officeLiftFloor(this.game.area.def.id);
    if (floor === undefined || !this.canOpen()) return;
    this.current.textContent = `現在 ${floor}F：${OFFICE_FLOORS[floor - 1].name}　行き先を選んでください`;
    this.buttons.replaceChildren();
    for (const destination of [...OFFICE_FLOORS].reverse()) {
      const button = document.createElement('button'); button.type = 'button';
      button.dataset.floor = String(destination.floor);
      button.disabled = destination.floor === floor;
      const number = document.createElement('span'); number.className = 'elevator-number'; number.textContent = `${destination.floor}F`;
      const name = document.createElement('span'); name.textContent = destination.name;
      button.append(number, name);
      button.addEventListener('click', () => {
        if (!this.isOpen || officeLiftFloor(this.game.area.def.id) !== floor) return;
        if (this.game.warp(officeLiftArrival(destination.floor))) this.close();
      });
      this.buttons.append(button);
    }
    this.root.hidden = false;
    this.buttons.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  }
  close(): void { this.root.hidden = true; this.onClose(); }
  handleKey(event: KeyboardEvent): void {
    if (event.code === 'Escape') { event.preventDefault(); this.close(); }
    else if (event.code === 'Tab') {
      const items = [...this.root.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
      const index = items.indexOf(document.activeElement as HTMLButtonElement);
      if (event.shiftKey && index <= 0) { event.preventDefault(); items.at(-1)?.focus(); }
      else if (!event.shiftKey && index === items.length - 1) { event.preventDefault(); items[0]?.focus(); }
    }
  }
}
