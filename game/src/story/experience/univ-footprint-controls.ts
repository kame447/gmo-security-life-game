/**
 * 「公開された昔の写真」の操作画面。架空のSNS検索で、見る人ごとの見え方を確かめ、
 * 友達への依頼と検索結果の削除申請を自分で行う。実在のサービスや通信は使わない。
 * 結果の ID は従来の選択肢（leave / delete）のまま。
 */
type Viewer = 'stranger' | 'friend';
type Post = { id: string; title: string; owner: string; scope: 'public' | 'friends'; note: string };

const BASE_POSTS: readonly Post[] = [
  { id: 'trip', title: '修学旅行の夜', owner: 'ハル', scope: 'public', note: '寝ているところが写っている。自分の名前で検索すると見つかる。' },
  { id: 'club', title: '部活の集合写真', owner: '自分', scope: 'friends', note: '部活の仲間と撮った写真。' },
];

function node(tag: 'p' | 'strong', text: string): HTMLElement {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

function action(label: string, run: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'life-choice-option';
  button.textContent = label;
  button.addEventListener('click', run);
  return button;
}

export function renderUnivFootprint(container: HTMLElement, choose: (choiceId: string) => void): void {
  const POSTS = BASE_POSTS.map(post => ({ ...post }));
  let viewer: Viewer = 'stranger';
  let friendAsked = false;
  let searchRemoval = false;
  let openId: string | undefined;

  // 友達が下げれば誰からも消える。検索結果の削除申請だけでは、友達からはまだ見える。
  const visible = (post: Post): boolean => {
    if (post.id === 'trip') {
      if (friendAsked) return false;
      if (searchRemoval) return viewer === 'friend';
    }
    return post.scope === 'public' || viewer === 'friend';
  };

  function show(...nodes: HTMLElement[]): void {
    container.replaceChildren(...nodes);
    container.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }

  function search(): void {
    const status = node('p', `${viewer === 'stranger' ? '知らない人' : '友達'}の画面で「自分の名前」を検索した結果`);
    status.setAttribute('role', 'status');
    const rows = POSTS.filter(visible).map(post =>
      action(`${post.title}（投稿：${post.owner}）`, () => { openId = post.id; detail(); }));
    const empty = rows.length ? [] : [node('p', '該当する投稿は表示されません。')];
    const switcher = action(viewer === 'stranger' ? '友達として見る' : '知らない人として見る', () => {
      viewer = viewer === 'stranger' ? 'friend' : 'stranger';
      search();
    });
    show(node('strong', 'SNS・検索'), status, ...rows, ...empty, switcher, ...closers());
  }

  function detail(): void {
    const post = POSTS.find(item => item.id === openId);
    if (!post) { search(); return; }
    const scopeLabel = post.scope === 'public' ? '全体に公開' : '友達だけに公開';
    const parts: HTMLElement[] = [node('strong', post.title), node('p', `投稿：${post.owner}`),
      node('p', `公開範囲：${scopeLabel}`), node('p', post.note)];
    if (post.id === 'trip') {
      parts.push(
        action(friendAsked ? 'ハルに削除を頼んだ' : 'ハルに削除を頼む', () => { friendAsked = true; detail(); }),
        action(searchRemoval ? '検索結果の削除を申請した' : '検索結果からの削除を申請する', () => { searchRemoval = true; detail(); }));
      if (friendAsked) parts.push(node('p', 'ハル「ごめん、すぐ下げるね」'));
      if (searchRemoval) parts.push(node('p', '申請が通り、知らない人の検索結果には出なくなった。友達の画面には残っている。'));
    } else {
      const toggle = action(post.scope === 'friends' ? '公開範囲を全体にする' : '公開範囲を友達だけにする', () => {
        post.scope = post.scope === 'friends' ? 'public' : 'friends';
        detail();
      });
      parts.push(toggle, node('p', post.scope === 'public' ? '知らない人の検索結果にも、この投稿が出る。' : '知らない人の検索結果には出ない。'));
    }
    parts.push(action('検索結果へ戻る', search));
    show(...parts, ...closers());
  }

  function closers(): HTMLElement[] {
    const leave = action('投稿は今のまま閉じる', () => choose('leave'));
    leave.dataset.choiceId = 'leave';
    const done = action('依頼と申請を済ませて閉じる', () => choose('delete'));
    done.dataset.choiceId = 'delete';
    done.disabled = !(friendAsked && searchRemoval);
    return [leave, done];
  }

  search();
}
