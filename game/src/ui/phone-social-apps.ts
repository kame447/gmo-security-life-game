import type { PhoneModel } from '../phone/model';
import { FEED, SOCIAL_TOPICS, PairPuzzle, type Audience, type StoreAppId, type TopicId } from '../phone/installed-apps';
import './phone-social-apps.css';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag); node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};
const action = (label: string, onClick: () => void, cls = 'social-button') => {
  const button = el('button', cls, label); button.type = 'button'; button.addEventListener('click', onClick); return button;
};
const audienceLabels: Record<Audience, string> = { public: '全員', friends: '友達だけ', private: '自分だけ' };
const topic = (id: TopicId) => SOCIAL_TOPICS.find(item => item.id === id)!;
const icon = (id: string) => el('span', 'store-art ' + id, id === 'picdays' ? '◎' : '▦');

function photo(id: TopicId): HTMLElement {
  const art = el('div', 'social-photo photo-' + id);
  art.setAttribute('role', 'img'); art.setAttribute('aria-label', topic(id).title);
  // Local pixel-style artwork; never obtains a real photo or opens a camera.
  const shapes = id === 'park'
    ? '<path fill="#8ac16c" d="M0 62h160v38H0z"/><path fill="#e1c597" d="M60 62h22l43 38H40z"/><path fill="#5c8e4f" d="M11 29h35v42H11zM119 22h30v46h-30z"/><path fill="#8e6546" d="M26 53h7v24h-7zM132 47h7v25h-7z"/><path fill="#d99d73" d="M8 77h8v6H8zM22 83h8v6h-8zM144 80h8v6h-8z"/>'
    : id === 'town'
      ? '<path fill="#b9c5c6" d="M0 73h160v27H0z"/><path fill="#e5c4a1" d="M5 24h42v52H5z"/><path fill="#f4e5be" d="M51 34h52v42H51z"/><path fill="#cfb2aa" d="M109 20h46v56h-46z"/><path fill="#6a9aa8" d="M11 36h12v15H11zM28 36h12v15H28zM59 46h35v16H59zM117 31h30v18h-30z"/><path fill="#c86f62" d="M51 39h52v9H51z"/><path fill="#777f86" d="M0 86h160v14H0z"/><path stroke="#eee" stroke-dasharray="12 8" d="M0 93h160"/>'
      : '<path fill="#bd9575" d="M0 0h160v100H0z"/><path fill="#fff1cf" d="M22 14h64v73H22z"/><path stroke="#9ca9ac" stroke-width="2" d="M29 30h48M29 41h48M29 52h48M29 63h48M29 74h48"/><path fill="#426a8e" d="M96 15h11v64H96z"/><path fill="#f1d197" d="M96 79h11l-6 10z"/><path fill="#e8ab6f" d="M121 36h26v29h-26z"/><path fill="#f7f2dd" d="M124 39h20v23h-20z"/>';
  art.innerHTML = '<svg viewBox="0 0 160 100" aria-hidden="true" shape-rendering="crispEdges"><path fill="#a7d5eb" d="M0 0h160v100H0z"/><path fill="#fff6dc" d="M12 13h32v10H12zM95 9h35v11H95z"/>' + shapes + '</svg>';
  return art;
}

export function renderAppStore(model: PhoneModel): HTMLElement {
  const view = el('section', 'social-app store-view'); view.dataset.storeView = '';
  view.append(el('h1', '', 'アプリストア'), el('p', 'social-muted', 'おすすめのアプリ'));
  const catalog = model.storeCatalog, installed = model.installedAppState.installed;
  for (const app of catalog) {
    const row = el('article', 'store-card');
    const details = el('div', 'store-details');
    details.append(el('h2', '', app.label), el('p', 'social-muted', app.id === 'picdays' ? '写真・日常の投稿を楽しむSNS' : '何度でも遊べるカード合わせ'));
    const already = installed.includes(app.id as StoreAppId);
    const button = action(already ? '開く' : '入手', () => {
      if (already) model.launch(app.id); else model.installApp(app.id as StoreAppId);
    }, 'store-get'); button.dataset.storeApp = app.id;
    row.append(icon(app.id), details, button); view.append(row);
  }
  return view;
}

export function renderPicDays(model: PhoneModel, initialTab: 'feed' | 'mine' | 'following' = 'feed'): HTMLElement {
  const root = el('section', 'social-app picdays'); root.dataset.socialApp = '';
  let tab = initialTab;
  let composer = false;
  const render = () => {
    root.replaceChildren();
    const state = model.installedAppState;
    const top = el('header', 'social-heading');
    top.append(el('h1', 'picdays-logo', 'PicDays'), action('＋ 投稿', () => { composer = !composer; render(); }, 'social-primary'));
    root.append(top);
    const tabs = el('nav', 'social-tabs');
    for (const [id, label] of [['feed', 'ホーム'], ['following', 'フォロー中'], ['mine', '自分の投稿']] as const) {
      const button = action(label, () => { tab = id; composer = false; render(); });
      button.dataset.socialTab = id; button.setAttribute('aria-pressed', String(tab === id)); tabs.append(button);
    }
    root.append(tabs);
    if (composer) {
      const form = el('section', 'social-compose');
      form.append(el('h2', '', '新しい投稿'));
      const choose = el('div', 'photo-options');
      let selected: TopicId = 'park';
      let audience: Audience = 'friends';
      const buttons = SOCIAL_TOPICS.map(item => {
        const button = action(item.title, () => {
          selected = item.id; renderPreview();
          buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.topic === selected)));
        });
        button.dataset.topic = item.id; button.setAttribute('aria-pressed', String(item.id === selected)); choose.append(button); return button;
      });
      const previewBox = el('div', 'social-preview');
      const renderPreview = () => previewBox.replaceChildren(photo(selected), el('p', '', topic(selected).caption));
      renderPreview();
      const label = el('p', 'social-muted', '公開範囲');
      const audiences = el('div', 'social-tabs');
      const audienceButtons = (Object.keys(audienceLabels) as Audience[]).map(a => {
        const b = action(audienceLabels[a], () => {
          audience = a; audienceButtons.forEach(other => other.setAttribute('aria-pressed', String(other.dataset.audience === audience)));
        });
        b.dataset.audience = a; b.setAttribute('aria-pressed', String(a === audience)); audiences.append(b); return b;
      });
      const send = action('投稿する', () => { if (model.publishSocialPost(selected, audience)) { composer = false; tab = 'mine'; render(); } }, 'social-primary');
      send.dataset.socialPublish = '';
      form.append(choose, previewBox, label, audiences, send, action('キャンセル', () => { composer = false; render(); }));
      root.append(form); return;
    }
    if (tab === 'mine') {
      if (!state.posts.length) root.append(el('p', 'social-empty', 'まだ投稿がありません。'));
      for (const post of state.posts) {
        const item = el('article', 'social-post'); item.dataset.postId = String(post.id);
        item.append(el('div', 'social-author', '自分 · ' + audienceLabels[post.audience]), photo(post.topic), el('p', '', topic(post.topic).caption));
        const controls = el('div', 'social-controls');
        for (const a of Object.keys(audienceLabels) as Audience[]) {
          const b = action(audienceLabels[a], () => { model.changeSocialAudience(post.id, a); render(); });
          b.dataset.postAudience = a; b.setAttribute('aria-pressed', String(a === post.audience)); controls.append(b);
        }
        controls.append(action('削除', () => { model.deleteSocialPost(post.id); render(); }, 'social-delete'));
        item.append(controls); root.append(item);
      }
      return;
    }
    const feed = tab === 'following' ? FEED.filter(item => state.following.some(id => id === item.id)) : FEED;
    if (!feed.length) root.append(el('p', 'social-empty', '気になる投稿の人をフォローしてみよう。'));
    for (const post of feed) {
      const item = el('article', 'social-post');
      const head = el('header', 'social-author');
      const avatar = el('span', 'social-avatar', post.avatar);
      const follow = action(state.following.includes(post.id) ? 'フォロー中' : 'フォロー', () => { model.followSocialAuthor(post.id); render(); });
      follow.dataset.socialFollow = post.id;
      follow.setAttribute('aria-pressed', String(state.following.includes(post.id)));
      head.append(avatar, el('span', '', post.author), follow);
      item.append(head, photo(post.topic), el('p', '', post.caption));
      const liked = state.likes.includes(post.id);
      const like = action((liked ? '♥' : '♡') + ' ' + (post.likes + Number(liked)), () => { model.likeSocialPost(post.id); render(); });
      like.dataset.socialLike = post.id; like.setAttribute('aria-pressed', String(liked)); item.append(like);
      root.append(item);
    }
  };
  render(); return root;
}

const symbols = ['★', '●', '▲', '◆', '☀', '♥'] as const;
export class ClassPuzzleView {
  private round = new PairPuzzle();
  private savedRound = false;
  render(model: PhoneModel): HTMLElement {
    const root = el('section', 'social-app puzzle-app'); root.dataset.puzzleApp = '';
    const draw = () => {
      const puzzle = this.round, stats = model.installedAppState.puzzle;
      root.replaceChildren();
      root.append(el('h1', '', 'クラスパズル'), el('p', 'social-muted', '同じ絵柄のカードを2枚ずつ見つけよう。'));
      const statsRow = el('div', 'puzzle-stats');
      statsRow.append(el('span', '', 'ペア ' + puzzle.pairs + ' / 6'), el('span', '', puzzle.moves + ' 回'));
      root.append(statsRow);
      const board = el('div', 'puzzle-board');
      puzzle.tiles.forEach((value, i) => {
        const visible = puzzle.visible(i), matched = puzzle.matched(i);
        const tile = action(visible ? symbols[value] : '？', () => {
          if (!puzzle.flip(i)) return;
          if (puzzle.completed && !this.savedRound) { this.savedRound = model.recordPuzzle(puzzle.moves); }
          draw();
        }, 'puzzle-tile' + (visible ? ' revealed' : '') + (matched ? ' matched' : ''));
        tile.dataset.puzzleTile = String(i); tile.disabled = matched;
        tile.setAttribute('aria-label', visible ? 'カード ' + (i + 1) + '：' + symbols[value] : 'カード ' + (i + 1) + ' をめくる');
        board.append(tile);
      });
      root.append(board, el('p', 'puzzle-result', puzzle.completed ? 'クリア！ 全てのペアを見つけたね。' : 'カードをめくって絵柄を覚えよう。'));
      const newRound = action('もう一度遊ぶ', () => { this.round = new PairPuzzle(); this.savedRound = false; draw(); }, 'social-primary');
      newRound.dataset.puzzleRestart = '';
      root.append(newRound, el('p', 'social-muted', 'クリア ' + stats.completed + ' 回　最少 ' + (stats.bestMoves ?? '–') + ' 回'));
    };
    draw(); return root;
  }
}
