/**
 * 「公開された昔の写真」（story.univ.footprint）をスマホで操作する。
 * ウェブで自分の名前を検索すると、ハルが公開している修学旅行の写真が出る（ログインしていない人の見え方）。
 * - 検索結果の「︙」から、検索結果からの削除をリクエストできる（知らない人の検索には出なくなる）。
 * - トークでハルに削除を頼むと、投稿そのものが消える。
 * 両方を済ませて上の帯の「確かめ終えた」で delete。何もせずに「自分が載せた写真ではない」と説明すると leave。
 */
import { h } from '../../../ui/desktop/desktop';
import { siteHeader, webPage } from '../../../ui/desktop/web-kit';
import { Handset, hsButton, hsText } from '../../../ui/handset/handset';
import { PhoneBrowser, phoneChatApp, type ChatThread } from '../../../ui/handset/apps';
import { pcContext } from '../pc/context';

const POST_URL = 'https://picdays.example/haru/trip-night';
const SEARCH = (query: string) => `https://search.example/?q=${encodeURIComponent(query)}`;

export function renderUnivFootprint(container: HTMLElement, choose: (choiceId: string) => void): void {
  let finished = false;
  const finish = (id: string) => { if (!finished) { finished = true; choose(id); } };
  const state = { friendDeleted: false, searchRemoved: false };
  const name = pcContext().playerName();

  const haru: ChatThread = {
    id: 'haru', name: 'ハル',
    messages: [{ from: 'ハル', text: '久しぶり！ 就活どう？' }],
    replies: () => haru.messages.some(message => message.from === 'me') ? [] : [
      { id: 'ask-delete', label: '修学旅行の寝顔の写真、消してほしいと頼む',
        text: 'ねえ、修学旅行の夜の写真（寝てるやつ）、まだ全体公開になってて、名前で検索すると出てくるんだ。就活で見られるかもしれないから、消してもらえないかな？' },
    ],
    guide: () => haru.messages.some(message => message.from === 'me') ? undefined
      : { goal: 'ハルとのトークを開いている', how: ['写真を消してほしいと頼むなら、下の返事のボタン', '頼まないなら、スマホ下の「‹ 戻る」や「ホーム」でほかの画面へ'] },
    onSend: (_id, handset) => {
      haru.messages.push({ from: 'ハル', text: 'ごめん！ 全然気づいてなかった。今すぐ消すね。ほかにも気になる写真があったら言って。' });
      state.friendDeleted = true;
      handset.setHint(progressHint());
    },
  };

  /** した操作に合わせた「やること」。どちらを済ませたか・残っている操作の場所を示す。 */
  const progressHint = () => ({
    goal: state.friendDeleted && state.searchRemoved ? 'ハルの投稿の削除と、検索結果からの削除のリクエストが済んだ'
      : state.friendDeleted ? 'ハルが投稿を消してくれた。検索結果には古い内容が残っているかもしれない'
      : state.searchRemoved ? '検索結果からの削除をリクエストした。投稿そのものはハルのアカウントに残っている'
      : `自分の名前「${name}」の検索結果に出る写真をどうするか決める`,
    how: [
      ...(state.searchRemoved ? [] : ['検索結果は「ウェブ」アプリ。結果の下の「︙ この結果について」から、検索結果からの削除をリクエストできる']),
      ...(state.friendDeleted ? [] : ['投稿したハルには、スマホ下の「ホーム」→「トーク」→「ハル」で連絡できる']),
      '終わったら上の「確かめ終えた」',
    ],
  });

  const browser = new PhoneBrowser({
    home: SEARCH(name),
    searchUrl: SEARCH,
    page: url => {
      if (url.startsWith('https://search.example/')) {
        const query = decodeURIComponent(url.split('q=')[1] ?? '');
        return { title: `${query} - 検索`, render: nav => {
          const page = webPage();
          const main = h('main', 'web-main');
          main.append(h('p', 'web-muted', `「${query}」の検索結果（ログインしていない人にも同じように表示されます）`));
          // 投稿が消えても、検索結果には古い内容がしばらく残る（削除のリクエストで外れる）。
          const showTrip = query.includes(name) && !state.searchRemoved;
          if (showTrip) {
            const card = h('div', 'web-card');
            const more = hsButton('︙ この結果について', () => handsetRef.showSheet(close => {
              const box = h('div');
              box.style.display = 'grid';
              box.style.gap = '8px';
              const request = hsButton('検索結果からの削除をリクエスト', () => {
                state.searchRemoved = true;
                close();
                nav.reload();
                handsetRef.setHint(progressHint());
              }, 'is-danger');
              request.dataset.searchRemoval = '';
              box.append(hsText('本人が写った写真を、検索結果から外すよう申請できます。投稿そのものは消えません。', 'is-muted'), request,
                hsButton('キャンセル', close, 'is-secondary'));
              return box;
            }), 'is-link');
            more.dataset.searchMore = '';
            card.append(h('span', 'web-muted', POST_URL), nav.link('修学旅行の夜（PicDays・ハル）', POST_URL),
              h('p', '', `${name}、爆睡中（笑）　#修学旅行`),
              ...(state.friendDeleted ? [h('p', 'web-muted', '※ リンク先のページは削除されていますが、検索結果には古い内容が残っています。')] : []), more);
            main.append(card);
          }
          const club = h('div', 'web-card');
          club.append(h('span', 'web-muted', 'https://minato-high.example/news'), h('strong', '', '文化祭のお知らせ（みなと高校）'));
          main.append(club);
          if (!showTrip) main.append(h('p', 'web-muted', '削除のリクエストが通り、修学旅行の写真は検索結果に出なくなった。'));
          page.append(main);
          return page;
        } };
      }
      if (url === POST_URL) return { title: '修学旅行の夜 - PicDays', color: '#d9487a', render: () => {
        const page = webPage();
        page.append(siteHeader('PicDays', '#d9487a'));
        const main = h('main', 'web-main');
        main.append(...(state.friendDeleted ? [h('p', '', 'この投稿は削除されました。')]
          : [h('strong', '', 'ハル'), h('p', '', `${name}、爆睡中（笑）　#修学旅行`), h('p', 'web-muted', '公開範囲：全体　いいね 41')]));
        page.append(main);
        return page;
      } };
      return undefined;
    },
  });

  const handset: Handset = new Handset({
    label: '自分のスマホ', time: '16:20',
    apps: [browser.app(), phoneChatApp({ name: 'トーク', threads: () => [haru] })],
    hint: progressHint(),
    gameActions: [{ id: 'footprint-done', label: '確かめ終えた', run: () => {
      if (state.friendDeleted && state.searchRemoved) finish('delete');
      else if (!state.friendDeleted && !state.searchRemoved) finish('leave');
      else handset.setHint({ goal: state.friendDeleted ? 'ハルは投稿を消してくれた。検索結果には古い写真の情報がまだ残っている'
        : '検索結果からは外れた。でも投稿そのものはハルのアカウントに残っていて、友達やリンクを知る人には見える', how: progressHint().how });
    } }],
  });
  const handsetRef = handset;
  handset.mount(container);
  handset.open('web');
}
