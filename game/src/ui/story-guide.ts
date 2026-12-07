import type { StoryGuidePresentation } from '../story/director';
import { itemIcon } from './bag-hotbar/icons';
import { SEVERITY_LABELS, VERDICT_LABELS } from '../story/security-report';
import './story-guide.css';

/** ゲームの目的と進め方。操作の説明より前に読む（画像なし）。 */
const INTRO = [
  { title: 'このゲームについて', desktop: '中学生から老後までの人生を、町を歩きながら過ごすゲームだよ。日々の選択で、お金・友達・成長、そしてセキュリティの評価が変わっていくよ。', keys: '' },
  { title: '人生の進め方', desktop: '画面左上に「次の出来事」と場所が出るよ。地図の「！」へ向かうか、スマホに連絡が来るのを待とう。やることを全部終えたら、自室のベッドで次の時期へ進めるよ。', keys: '左上の案内　/　地図の「！」' },
  { title: 'セキュリティの落とし穴', desktop: 'メール・SNS・通販・Wi-Fi などには、だましの手口がまぎれているよ。差出人やアドレス、http と鍵マークなどの手がかりをよく見て選ぼう。選んだ結果は、あとで人生に返ってくるよ。', keys: '' },
  { title: 'お金と持ち物', desktop: 'お金はアルバイトや仕事で増え、買い物や出来事で使うよ。足りない物は買えないし、持ち物が出来事で役に立つこともあるよ。', keys: 'I：もちもの' },
].map(page => ({ ...page, touch: page.desktop, image: false as const }));
const CONTROLS = [
  { title: '移動する', desktop: '矢印キー、または WASD キーで移動できるよ。', touch: '画面左下の丸を、進みたい方向にスライドしよう。指を離すと止まるよ。', keys: '↑ ↓ ← →　/　W A S D' },
  { title: '走る', desktop: 'Shift キーを押しながら移動すると走れるよ。', touch: '左下の丸を大きく倒したままにすると、歩きからダッシュに切り替わるよ。右下のダッシュボタンも使えるよ。', keys: 'Shift ＋ 移動キー' },
  { title: '話す・調べる', desktop: '人や物に近づき、向かい合って Z・Space・Enter を押そう。', touch: '人や物に近づき、向かい合って A ボタンを押そう。', keys: 'Z　/　Space　/　Enter' },
  { title: '画面上のボタン', desktop: 'もちもの（I）、かいわ（L）、保存（O）、地図などを開けるよ。', touch: '画面のメニューから、もちもの・かいわ・保存・地図を開けるよ。操作が分からなくなったら「？」を押そう。', keys: 'I　/　L　/　O　/　地図をクリック' },
].map((page, index) => ({ ...page, image: index + 1 }));
const GUIDE: readonly { title: string; desktop: string; touch: string; keys: string; image: number | false }[] = [...INTRO, ...CONTROLS];
const ITEMS = {
  phone: { title: 'スマホを手に入れた！', desktop: '右上のスマホボタン、または P キーで開けるよ。', touch: '画面上のスマホボタンをタップして開こう。', id: 'guide-phone' },
  bike: { title: '自転車を手に入れた！', desktop: '外で B キー、または「じてんしゃ」で乗り降りできるよ。走るときと同じ操作で加速できるよ。', touch: '外で「じてんしゃ」ボタンをタップすると乗り降りできるよ。走るときと同じ操作で加速できるよ。', id: 'guide-bike' },
  ic: { title: '交通系ICカードを手に入れた！', desktop: 'もちものの重要アイテムに追加されたよ。券売機でチャージして改札で使おう。', touch: 'もちものの重要アイテムに追加されたよ。券売機でチャージして改札で使おう。', id: 'transit-ic-card' },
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
  private current: StoryGuidePresentation = { kind: 'guide' };
  private page = 0;
  private touch = false;
  private readonly imageSets = new Map<boolean, readonly (GuideImage | undefined)[]>();
  private get images(): readonly (GuideImage | undefined)[] {
    const cached = this.imageSets.get(this.touch);
    if (cached) return cached;
    const images = GUIDE.map(info => info.image === false ? undefined :
      preloadGuideImage('/tutorial/' + (this.touch ? 'touch' : 'desktop') + '-' + info.image + '.png', info.title + 'のゲーム画面'));
    this.imageSets.set(this.touch, images);
    return images;
  }
  private pending = false;
  private generation = 0;
  constructor(stage: HTMLElement, private readonly onClose: () => void, private readonly isTouchEnabled: () => boolean) {
    this.root.id = 'story-guide'; this.root.hidden = true;
    this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-labelledby', 'story-guide-title');
    stage.append(this.root);
  }
  get isOpen() { return !this.root.hidden; }
  open(presentation: StoryGuidePresentation) {
    this.generation++;
    this.pending = false;
    this.touch = this.isTouchEnabled();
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
    if (!asset || asset.ready) { commit(); return; }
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
    delete this.root.dataset.verdict;
    if (this.current.kind === 'guide') {
      const info = GUIDE[this.page];
      title.textContent = info.title; text.textContent = this.touch ? info.touch : info.desktop;
      const counter = document.createElement('span'); counter.className = 'story-guide-counter'; counter.textContent = `${this.page + 1} / ${GUIDE.length}`;
      const figure = document.createElement('div'); figure.className = 'story-guide-figure';
      const asset = this.images[this.page];
      if (!asset) figure.hidden = true;
      else if (asset.ready) figure.append(asset.image);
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
    } else if (this.current.kind === 'security') {
      const report = this.current.report;
      this.root.dataset.verdict = report.verdict;
      const label = document.createElement('p'); label.className = 'story-guide-security-label'; label.textContent = 'セキュリティの判定';
      title.textContent = report.title;
      const badges = document.createElement('div'); badges.className = 'story-guide-security-badges';
      const verdict = document.createElement('span'); verdict.className = `story-guide-verdict is-${report.verdict}`; verdict.textContent = VERDICT_LABELS[report.verdict];
      const severity = document.createElement('span'); severity.className = `story-guide-severity is-${report.severity}`; severity.textContent = SEVERITY_LABELS[report.severity];
      badges.append(verdict, severity);
      if (report.damage) { const damage = document.createElement('span'); damage.className = 'story-guide-damage'; damage.textContent = '被害あり'; badges.append(damage); }
      const chosen = document.createElement('p'); chosen.className = 'story-guide-security-choice'; chosen.textContent = `えらんだこと：${report.choice}`;
      const lessonTitle = document.createElement('h3'); lessonTitle.className = 'story-guide-lesson-title'; lessonTitle.textContent = '見抜くポイント・次にすること';
      text.className = 'story-guide-lesson'; text.textContent = report.lesson;
      card.append(label, title, badges, chosen, lessonTitle, text, this.button('わかった！', () => this.close(), 'story-guide-primary'));
    } else if (this.current.kind === 'time') {
      title.textContent = this.current.title; text.textContent = this.current.detail ?? '';
      card.append(title, text, this.button('つづける', () => this.close(), 'story-guide-primary'));
    } else {
      const data = ITEMS[this.current.kind];
      title.textContent = data.title; text.textContent = this.touch ? data.touch : data.desktop;
      const art = document.createElement('div'); art.className = 'story-guide-item'; art.append(itemIcon(data.id));
      card.append(art, title, text, this.button('わかった！', () => this.close(), 'story-guide-primary'));
    }
    this.root.replaceChildren(card);
    card.querySelector<HTMLButtonElement>('.story-guide-primary')?.focus({ preventScroll: true });
  }
}
