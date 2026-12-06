import type { StoryPresentation } from '../story/director';
import { itemIcon } from './bag-hotbar/icons';
import './story-guide.css';

type GuidePresentation = Exclude<StoryPresentation, { kind: 'cutscene' }>;

const GUIDE = [
  { title: '移動する', desktop: '矢印キー、または WASD キーで移動できるよ。', touch: '画面左下の矢印を押して移動できるよ。', keys: '↑ ↓ ← →　/　W A S D' },
  { title: '走る', desktop: 'Shift キーを押しながら移動すると走れるよ。', touch: '右下のダッシュを押しながら、矢印を押すと走れるよ。', keys: 'Shift ＋ 移動キー' },
  { title: '話す・調べる', desktop: '人や物に近づき、向かい合って Z・Space・Enter を押そう。', touch: '人や物に近づき、向かい合って A ボタンを押そう。', keys: 'Z　/　Space　/　Enter' },
  { title: '画面上のボタン', desktop: 'もちもの（I）、かいわ（L）、保存（O）、地図などを開けるよ。', touch: 'もちもの・かいわ・保存・地図は画面の上から開けるよ。', keys: 'I　/　L　/　O　/　地図をクリック' },
] as const;
const ITEMS = {
  phone: { title: 'スマホを手に入れた！', text: '右上のスマホボタン、または P キーで開けるよ。', id: 'guide-phone' },
  bike: { title: '自転車を手に入れた！', text: '外で B キー、または「じてんしゃ」で乗り降りできるよ。走るときと同じ操作で加速できるよ。', id: 'guide-bike' },
  ic: { title: '交通系ICカードを手に入れた！', text: 'もちものの重要アイテムに追加されたよ。券売機でチャージして改札で使おう。', id: 'transit-ic-card' },
} as const;

interface GuideImage {
  image: HTMLImageElement;
  ready: boolean;
  done: Promise<void>;
}
function preloadGuideImage(src: string, alt: string): GuideImage {
  const image = new Image();
  image.alt = alt;
  image.decoding = 'async';
  image.src = src;
  const asset: GuideImage = { image, ready: false, done: Promise.resolve() };
  asset.done = image.decode().then(() => { asset.ready = true; }, () => {});
  return asset;
}

export class StoryGuidePanel {
  private readonly root = document.createElement('section');
  private current: GuidePresentation = { kind: 'guide' };
  private page = 0;
  private readonly touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  private readonly images: readonly GuideImage[];
  private pending = false;
  private generation = 0;
  constructor(stage: HTMLElement, private readonly onClose: () => void) {
    this.images = GUIDE.map((info, index) =>
      preloadGuideImage('/tutorial/' + (this.touch ? 'touch' : 'desktop') + '-' + (index + 1) + '.png', info.title + 'のゲーム画面'));
    this.root.id = 'story-guide'; this.root.hidden = true;
    this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-labelledby', 'story-guide-title');
    stage.append(this.root);
  }
  get isOpen() { return !this.root.hidden; }
  open(presentation: GuidePresentation) {
    this.generation++;
    this.pending = false;
    this.current = presentation; this.page = 0;
    this.root.hidden = false; this.render();
  }
  private close() {
    this.generation++;
    this.pending = false;
    this.root.hidden = true; this.root.replaceChildren(); this.onClose();
  }
  private button(label: string, action: () => void, className = '') {
    const button = document.createElement('button'); button.type = 'button'; button.textContent = label; button.className = className; button.onclick = action; return button;
  }
  private advance() {
    if (this.pending) return;
    if (this.current.kind === 'guide' && this.page < GUIDE.length - 1) this.goTo(this.page + 1);
    else this.close();
  }
  private goTo(page: number) {
    if (this.pending || this.current.kind !== 'guide' || !this.isOpen) return;
    const asset = this.images[page];
    const generation = ++this.generation;
    const commit = () => {
      if (generation !== this.generation || !this.isOpen) return;
      this.pending = false;
      this.page = page;
      this.render();
    };
    if (asset.ready) { commit(); return; }
    this.pending = true;
    this.root.querySelector('.story-guide-figure')?.setAttribute('aria-busy', 'true');
    this.root.querySelectorAll<HTMLButtonElement>('.story-guide-actions button:not(.story-guide-skip)').forEach(button => { button.disabled = true; });
    void asset.done.then(commit);
  }
  handleKey(event: KeyboardEvent) {
    if (!this.isOpen) return;
    if (event.code === 'Tab') {
      event.preventDefault();
      const buttons = [...this.root.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
      if (buttons.length) buttons[(buttons.indexOf(document.activeElement as HTMLButtonElement) + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
      return;
    }
    event.preventDefault(); if (event.repeat) return;
    if (event.code === 'Escape') this.close();
    else if (event.code === 'ArrowLeft' && this.current.kind === 'guide' && this.page > 0) this.goTo(this.page - 1);
    else if (['KeyZ', 'Space', 'Enter', 'ArrowRight'].includes(event.code)) this.advance();
  }
  private render() {
    const card = document.createElement('div'); card.className = 'story-guide-card';
    const title = document.createElement('h2'); title.id = 'story-guide-title';
    const text = document.createElement('p');
    this.root.dataset.kind = this.current.kind;
    if (this.current.kind === 'guide') {
      const info = GUIDE[this.page];
      title.textContent = info.title; text.textContent = this.touch ? info.touch : info.desktop;
      const counter = document.createElement('span'); counter.className = 'story-guide-counter'; counter.textContent = `${this.page + 1} / ${GUIDE.length}`;
      const figure = document.createElement('div'); figure.className = 'story-guide-figure';
      const asset = this.images[this.page];
      if (asset.ready) figure.append(asset.image);
      else {
        figure.textContent = '画像を読み込み中…';
        const generation = this.generation;
        void asset.done.then(() => {
          if (generation !== this.generation || !this.isOpen || !figure.isConnected) return;
          if (asset.ready) figure.replaceChildren(asset.image);
          else figure.textContent = '画像を読み込めませんでした。操作説明をご確認ください。';
        });
      }
      const keys = document.createElement('div'); keys.className = 'story-guide-keys'; keys.textContent = this.touch ? '' : info.keys;
      const actions = document.createElement('div'); actions.className = 'story-guide-actions';
      const back = this.button('もどる', () => this.goTo(this.page - 1)); back.disabled = this.page === 0;
      actions.append(back, this.button('スキップ', () => this.close(), 'story-guide-skip'), this.button(this.page === GUIDE.length - 1 ? 'わかった！' : 'つぎへ', () => this.advance(), 'story-guide-primary'));
      card.append(counter, title, figure, text, keys, actions);
    } else if (this.current.kind === 'time') {
      title.textContent = this.current.title; text.textContent = this.current.detail ?? '';
      card.append(title, text, this.button('つづける', () => this.close(), 'story-guide-primary'));
    } else {
      const data = ITEMS[this.current.kind];
      title.textContent = data.title; text.textContent = data.text;
      const art = document.createElement('div'); art.className = 'story-guide-item'; art.append(itemIcon(data.id));
      card.append(art, title, text, this.button('わかった！', () => this.close(), 'story-guide-primary'));
    }
    this.root.replaceChildren(card);
    card.querySelector<HTMLButtonElement>('.story-guide-primary')?.focus({ preventScroll: true });
  }
}
