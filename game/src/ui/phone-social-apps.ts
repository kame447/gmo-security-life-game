import type { PhoneModel } from '../phone/model';
import { SOCIAL_TOPICS, RANDOM_OPPONENTS, OpponentPuzzle, RANDOM_PUZZLE_LEVELS, FRIEND_PUZZLE_SIZE, FRIEND_PUZZLE_TUNING, type PuzzleLevel, type PuzzleSize, type Audience, type StoreAppId, type TopicId, type PuzzleOpponent, type FriendAccount } from '../phone/installed-apps';
import { renderAccountAvatar, renderPicdaysPhoto } from './picdays-art';
import { publicAccount } from '../phone/picdays-catalog';
import { renderAppPassword } from './phone-settings';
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
const audienceDetails: Record<Audience, string> = {
  public: '知らない人も閲覧でき、写真を保存・共有できます。',
  friends: '友達が保存・共有すると、ほかの人に届くことがあります。',
  private: '閲覧できるのは自分だけです。',
};
const topic = (id: TopicId) => SOCIAL_TOPICS.find(item => item.id === id)!;
const icon = (id: string) => el('span', 'store-art ' + id, id === 'picdays' ? '◎' : '▦');

function photo(id:TopicId,seed=0,caption='',author='自分',authorId?:string):HTMLElement {
  return renderPicdaysPhoto(id,seed,caption,topic(id).title,author,authorId);
}

export function renderAppStore(model: PhoneModel): HTMLElement {
  const view = el('section', 'social-app store-view'); view.dataset.storeView = '';
  view.append(el('h1', '', 'アプリストア'), el('p', 'social-muted', 'おすすめのアプリ'));
  const catalog = model.storeCatalog, installed = model.installedAppState.installed;
  for (const app of catalog) {
    const row = el('article', 'store-card');
    const details = el('div', 'store-details');
    details.append(el('h2', '', app.label), el('p', 'social-muted', app.id === 'picdays' ? '写真・日常の投稿を楽しむSNS' : '友達やほかのプレイヤーと対戦'));
    const already = installed.includes(app.id as StoreAppId);
    const button = action(already ? '開く' : '入手', () => {
      if (already) model.launch(app.id); else model.installApp(app.id as StoreAppId);
    }, 'store-get'); button.dataset.storeApp = app.id;
    row.append(icon(app.id), details, button); view.append(row);
  }
  return view;
}

export function renderPicDays(model: PhoneModel): HTMLElement {
  const root=el('section','social-app picdays');root.dataset.socialApp='';
  let selectedFriend:FriendAccount|undefined;
  let tab:'feed'|'mine'|'following'|'friends'='feed', composer:'post'|'story'|null=null, limit=12;
  let storyIndex=-1, ownStory=false, signup=false;
  let receipt = '';
  const openRegistration=()=>{
    signup=false;
    root.replaceChildren(renderAppPassword(model,'picdays','create',()=>{selectedFriend=undefined;tab='feed';render();},render));
  };
  // アカウントがないうちは見るだけ。いいね・フォロー・投稿を押したらアカウント作成を案内する。
  const member=(run:()=>void)=>()=>{if(model.appHasAccount('picdays'))run();else{signup=true;render();}};
  const storyRows=()=>ownStory?model.socialStories.map(story=>({author:'自分',authorId:'self',topic:story.topic,seed:story.id,caption:topic(story.topic).caption,time:'あなたのストーリー',audience:model.socialAudience(story.audience)})):
    model.socialStoryFeed.map(story=>({...story,audience:'public' as Audience}));
  const render=()=>{
    root.replaceChildren(); const state=model.installedAppState;
    if(storyIndex>=0){
      const rows=storyRows(); const story=rows[storyIndex];
      if(!story){storyIndex=-1;render();return;}
      const view=el('div','story-view');view.dataset.storyViewer='';
      const progress=el('div','story-progress');
      for(let i=0;i<rows.length;i++)progress.append(el('span',i<=storyIndex?'seen':''));
      const header=el('header','story-header');header.append(renderAccountAvatar(story.author,story.authorId),el('span','',story.author),el('small','',story.time),action('×',()=>{storyIndex=-1;render();},'story-close'));
      view.append(progress,header,photo(story.topic,story.seed,story.caption,story.author,story.authorId),el('p','story-caption',story.caption));
      const controls=el('div','story-controls');
      const prev=action('‹ 前へ',()=>{storyIndex=Math.max(0,storyIndex-1);render();});prev.disabled=storyIndex===0;
      const next=action(storyIndex===rows.length-1?'閉じる':'次へ ›',()=>{storyIndex=storyIndex===rows.length-1?-1:storyIndex+1;render();});
      controls.append(prev,next);view.append(controls);root.append(view);return;
    }
    const top=el('header','social-heading');
    const post=action('＋',member(()=>{receipt='';composer='post';render();}),'sns-icon-button');post.setAttribute('aria-label','新しい投稿');
    const settings=action('⚙',()=>model.navigate('preferences'),'sns-icon-button');settings.setAttribute('aria-label','PicDaysの設定');settings.dataset.appPreferences='picdays';
    top.append(el('h1','picdays-logo','PicDays'),post,settings);root.append(top);
    if(signup){
      const card=el('section','social-compose sns-signup');card.dataset.socialSignup='';
      const create=action('アカウントを作成',openRegistration,'social-primary');create.dataset.socialSignupCreate='';
      card.append(el('h2','','アカウントを作成しよう'),el('p','','いいね・フォロー・投稿は、自分のアカウントを作ってからできるよ。'),create,action('あとで',()=>{signup=false;render();}));
      root.append(card);return;
    }
    if(composer){
      const kind=composer;
      const audience = model.socialAudience(model.socialPrivacy[kind === 'story' ? 'stories' : 'posts']);
      const visibility = '公開範囲：' + audienceLabels[audience] + '。' + audienceDetails[audience];
      const form=el('section','social-compose');form.dataset.socialComposer=kind;
      form.append(el('h2','',kind==='story'?'ストーリーを作成':'新しい投稿'));
      let selected:TopicId='park';
      const preview=el('div','social-preview'), choose=el('div','photo-options');
      const renderPreview=()=>preview.replaceChildren(photo(selected,0,topic(selected).caption,'自分','self'),el('p','',topic(selected).caption));
      const choices=SOCIAL_TOPICS.map(item=>{
        const button=action(item.title,()=>{selected=item.id;renderPreview();choices.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.topic===selected)));});
        button.dataset.topic=item.id;button.setAttribute('aria-pressed',String(item.id===selected));choose.append(button);return button;
      });
      renderPreview();
      const send=action(kind==='story'?'ストーリーに追加':'投稿する',()=>{
        const ok=kind==='story'?model.publishSocialStory(selected):model.publishDefaultSocialPost(selected);
        if(ok){
          receipt = (kind === 'story' ? 'ストーリーに追加しました。' : '投稿しました。') + visibility;
          composer=null;tab=kind==='story'?'feed':'mine';render();
        }
      },'social-primary');send.dataset.socialPublish='';
      const details = el('p', 'sns-audience', visibility);
      details.dataset.socialAudiencePreview = audience;
      form.append(choose,preview,details,send,action('キャンセル',()=>{composer=null;render();}));root.append(form);return;
    }
    if(receipt){
      const status = el('p', 'sns-publication', receipt);
      status.dataset.socialPublication = '';
      status.setAttribute('role', 'status');
      root.append(status);
    }
    if(selectedFriend){
      const friend=selectedFriend;
      const posts=model.socialFeed.filter(post=>post.authorId===friend.id);
      const profile=el('section','sns-profile');profile.dataset.friendProfile=friend.id;
      profile.append(action('‹ 戻る',()=>{selectedFriend=undefined;render();}),renderAccountAvatar(friend.name,friend.id,'profile-avatar'),el('h2','',friend.name),el('p','social-muted','@'+friend.handle),el('p','',friend.bio),el('p','',posts.length+' 投稿'));
      const saved=posts.find(post=>state.following.includes(post.id));
      if(posts.length){const follow=action(saved?'フォロー中':'フォロー',member(()=>{model.followSocialAuthor(saved?.id??posts[0].id);render();}),'social-primary');follow.dataset.friendFollow=friend.id;profile.append(follow);}
      root.append(profile);
      for(const post of posts){const item=el('article','social-post');item.append(photo(post.topic,post.seed,post.caption,post.author,post.authorId),el('p','',post.caption));root.append(item);}
      return;
    }
    if(tab==='feed'&&!model.appHasAccount('picdays')){
      const guest=el('section','sns-guest');guest.dataset.socialGuest='';
      const create=action('アカウントを作成',openRegistration,'social-primary');create.dataset.socialGuestCreate='';
      guest.append(el('p','','今は見るだけ。アカウントを作ると、いいね・フォロー・投稿ができるよ。'),create);root.append(guest);
    }
    if(tab==='feed'){
      const stories=el('div','sns-stories');stories.dataset.storyStrip='';
      const add=action('＋',member(()=>{receipt='';composer='story';render();}),'story-add');add.dataset.storyAdd='';
      const own=el('div','story-item');own.append(add,el('span','','ストーリー'));stories.append(own);
      if(model.socialStories.length){
        const mine=el('div','story-item'), circle=action('',()=>{ownStory=true;storyIndex=0;render();},'story-ring');circle.dataset.ownStory='';
        circle.append(renderAccountAvatar('自分','self'));mine.append(circle,el('span','','自分'));stories.append(mine);
      }
      model.socialStoryFeed.forEach((story,i)=>{
        const item=el('div','story-item'),circle=action('',()=>{ownStory=false;storyIndex=i;render();},'story-ring');
        circle.dataset.storyIndex=String(i);circle.setAttribute('aria-label',story.author+'のストーリー');
        circle.append(renderAccountAvatar(story.author,story.authorId));item.append(circle,el('span','',story.author));stories.append(item);
      });
      root.append(stories);
    }
    if(tab==='friends'){
      const friends=el('section','sns-friends');friends.dataset.friendAccounts='';
      friends.append(el('h2','','友達のアカウント'),el('p','social-muted','連絡先にいる友達'));
      if(!model.friendAccounts.length)friends.append(el('p','social-empty','友達と連絡先を交換すると、ここからアカウントを見つけられます。'));
      for(const friend of model.friendAccounts){
        const row=action('',()=>{selectedFriend=friend;render();},'friend-profile-row');row.dataset.friendAccount=friend.id;
        const info=el('span','friend-info');info.append(el('strong','',friend.name),el('small','social-muted','@'+friend.handle));
        row.append(renderAccountAvatar(friend.name,friend.id),info,el('span','social-muted','プロフィール ›'));friends.append(row);
      }
      root.append(friends);
    }else if(tab==='mine'){
      const profile=el('section','sns-profile');profile.append(renderAccountAvatar('自分','self','profile-avatar'),el('h2','','自分'),el('p','',state.posts.length+' 投稿　'+state.following.length+' フォロー中'));
      if(!model.appHasAccount('picdays')){
        const create=action('アカウントを作成',openRegistration,'social-primary');
        create.dataset.socialRegister='';profile.append(create);
      }
      root.append(profile);
      if(!state.posts.length)root.append(el('p','social-empty','まだ投稿がありません。'));
      for(const post of state.posts){
        const item=el('article','social-post');item.dataset.postId=String(post.id);item.dataset.effectiveAudience=model.socialAudience(post.audience);
        const author=el('div','social-author');author.append(renderAccountAvatar('自分','self'),el('span','','自分 · '+audienceLabels[model.socialAudience(post.audience)]));
        item.append(author,photo(post.topic,post.id,topic(post.topic).caption,'自分','self'),el('p','',topic(post.topic).caption),action('削除',()=>{model.deleteSocialPost(post.id);render();},'social-delete'));root.append(item);
      }
    }else{
      const all=model.socialFeed;
      const followed=new Set(all.filter(post=>state.following.includes(post.id)).map(post=>post.author));
      const feed=tab==='following'?all.filter(post=>followed.has(post.author)):all;
      if(!feed.length)root.append(el('p','social-empty','気になる投稿の人をフォローしてみよう。'));
      const list=el('div','sns-feed');list.dataset.feedTotal=String(feed.length);
      for(const post of feed.slice(0,limit)){
        const item=el('article','social-post');item.dataset.feedPost=post.id;
        const head=el('header','social-author'),avatar=renderAccountAvatar(post.author,post.authorId);
        const known=publicAccount(post.author);if(known)item.dataset.publicAccount=known.kind;
        const isFollowing=followed.has(post.author), saved=all.find(p=>p.author===post.author&&state.following.includes(p.id));
        const follow=action(isFollowing?'フォロー中':'フォロー',member(()=>{model.followSocialAuthor(saved?.id??post.id);render();}));
        follow.dataset.socialFollow=post.id;follow.setAttribute('aria-pressed',String(isFollowing));const friend=model.friendAccounts.find(person=>person.id===post.authorId);
        const author=friend?action(post.author,()=>{selectedFriend=friend;render();},'sns-author-link'):el('span','',post.author);
        if(friend)author.dataset.friendAccount=friend.id;
        const identity=el('div','picdays-author-identity');identity.append(author);
        if(known)identity.append(el('small','social-muted',known.kind));
        head.append(avatar,identity,follow);
        item.append(head,photo(post.topic,post.seed,post.caption,post.author,post.authorId));
        const liked=state.likes.includes(post.id),like=action(liked?'♥':'♡',member(()=>{model.likeSocialPost(post.id);render();}),'sns-like');
        like.dataset.socialLike=post.id;like.setAttribute('aria-label','いいね');like.setAttribute('aria-pressed',String(liked));
        const meta=el('div','sns-meta');meta.append(like,el('span','',String(post.likes+Number(liked))+' 件のいいね'));
        item.append(meta,el('p','sns-caption',post.author+'　'+post.caption),el('small','social-muted',post.time));list.append(item);
      }
      root.append(list);
      if(limit<feed.length){const more=action('もっと見る',()=>{limit+=12;render();},'sns-more');more.dataset.feedMore='';root.append(more);}
    }
    const tabs=el('nav','sns-nav');
    for(const [id,label,symbol] of [['feed','ホーム','⌂'],['following','フォロー中','♡'],['friends','友達','♧'],['mine','プロフィール','●']] as const){
      const b=action('',()=>{tab=id;selectedFriend=undefined;limit=12;receipt='';render();});b.dataset.socialTab=id;b.setAttribute('aria-pressed',String(tab===id));b.append(el('span','',symbol),el('small','',label));tabs.append(b);
    }
    root.append(tabs);
  };
  render();return root;
}

const symbols=['★','●','▲','◆','☀','♥','☾','✿','♣','♠','✦','♪','1','2','3','4','5','6','7','8','9','0','＋','×'] as const;
const statsLine=(stats:PhoneModel['installedAppState'],size:PuzzleSize):string=>{
  const matches=stats.matches??{win:0,lose:0,draw:0};
  const rank=matches.win>=30?'マスター':matches.win>=10?'エキスパート':matches.win>=3?'チャレンジャー':'ルーキー';
  return rank+'　'+matches.win+'勝 '+matches.lose+'敗 '+matches.draw+'分　'+(stats.memoLink?.streak??0)+'連勝 / 最高 '+(stats.memoLink?.bestStreak??0)+'連勝　自己ベスト '+(stats.memoLink?.bestPoints[size]??'—')+' pt';
};
const PUZZLE_PACING_MS = { beforeFirstCard: 750, beforeSecondCard: 1100, reviewMismatch: 1400 };

export class ClassPuzzleView {
  private round=new OpponentPuzzle();
  private opponent?:PuzzleOpponent;
  private mode:'random'|'friend'='random';
  private lobby:'main'|'random'|'friends'='main';
  private savedRound=false;
  private level:PuzzleLevel=RANDOM_PUZZLE_LEVELS[1];
  private timer?: number;

  pause(): void {
    window.clearTimeout(this.timer);
    this.timer = undefined;
  }

  render(model:PhoneModel):HTMLElement{
    const root=el('section','social-app puzzle-app');root.dataset.puzzleApp='';
    const schedule=()=>{
      this.pause();
      if(!this.opponent||this.round.completed)return;
      const round=this.round;
      if(!round.hasMismatch&&round.turn!=='npc')return;
      const delay = round.hasMismatch ? PUZZLE_PACING_MS.reviewMismatch
        : round.firstCard === undefined ? PUZZLE_PACING_MS.beforeFirstCard : PUZZLE_PACING_MS.beforeSecondCard;
      this.timer=window.setTimeout(()=>{
        this.timer=undefined;
        if(!root.isConnected||this.round!==round||!this.opponent||!model.isOpen||
            model.currentApp?.id!=='class-puzzle'||model.currentScreen?.id!=='play'||model.appNeedsLogin('class-puzzle'))return;
        if(round.hasMismatch){round.hideMismatch();draw();return;}
        if(round.shouldNpcCharge()&&round.charge('npc')){draw();return;}
        const next=round.chooseNpcCard();
        if(next!==undefined){round.flip(next,'npc');draw();}
      },delay);
    };
    const start=(opponent:PuzzleOpponent,mode:'random'|'friend')=>{
      this.opponent=opponent;this.mode=mode;
      this.round=mode==='friend'
        ? new OpponentPuzzle(Math.random,opponent.puzzleMemory,FRIEND_PUZZLE_SIZE,FRIEND_PUZZLE_TUNING)
        : new OpponentPuzzle(Math.random,this.level.memory+Math.sign(opponent.puzzleMemory-6),this.level.size,this.level);
      this.savedRound=false;
      root.closest('.smartphone-body')?.scrollTo({top:0});
      draw();
    };
    const draw=()=>{
      const stats=model.installedAppState;
      const focused = document.activeElement;
      const restoreBoardFocus = focused instanceof HTMLElement && root.contains(focused) && !!focused.closest('.puzzle-board');
      const focusedTile = restoreBoardFocus ? focused.dataset.puzzleTile : undefined;
      root.replaceChildren();
      const heading=el('header','duel-heading');heading.append(el('h1','','メモリンク'));
      const settings=action('⚙',()=>model.navigate('preferences'),'sns-icon-button');settings.setAttribute('aria-label','メモリンクの設定');settings.dataset.appPreferences='class-puzzle';heading.append(settings);root.append(heading);
      const opponent=this.opponent;
      if(!opponent){
        root.append(el('p','memo-tagline','記憶 × 駆け引きのカードバトル'));
        const rules=el('details','memo-rules');rules.append(el('summary','','遊び方'),
          el('p','','同じ絵柄を2枚そろえると2 pt。★は3 pt。連続でそろえると2組目から毎回 +1 pt。外すと交代。'),
          el('p','','リンクチャージは各自1回。めくる前に使うと成功で +3 pt、失敗で相手に +2 pt。最後に得点の高い方が勝ち。'));
        root.append(rules);
        if(this.lobby==='random'){
          root.append(action('‹ 戻る',()=>{this.lobby='main';draw();}),el('h2','','ランダムマッチ'));
          root.append(el('p','social-muted','難易度を選んで対戦開始'));
          const levels=el('div','memo-difficulty');levels.setAttribute('aria-label','難易度');
          for(const level of RANDOM_PUZZLE_LEVELS){
            const button=action('',()=>{
              this.level=level;
              start(RANDOM_OPPONENTS[Math.floor(Math.random()*RANDOM_OPPONENTS.length)],'random');
            },'memo-level');
            button.dataset.puzzleSize=String(level.size);button.dataset.puzzleDifficulty=level.id;
            const info=el('span','memo-level-info');info.append(el('strong','',level.label+'　'+level.size+'枚'),el('small','',level.description));
            button.append(info,el('span','memo-level-best','最高 '+(stats.memoLink?.bestPoints[level.size]??'—')+' pt'),el('span','','›'));
            levels.append(button);
          }
          root.append(levels);
        }else if(this.lobby==='friends'){
          root.append(action('‹ 戻る',()=>{this.lobby='main';draw();}),el('h2','','フレンドマッチ'),el('p','social-muted','24枚・気軽に楽しめるやさしい対戦'));
          if(!model.friendAccounts.length)root.append(el('p','social-empty','フレンドがまだいません。友達からの招待や連絡先交換を待とう。'));
          for(const friend of model.friendAccounts){
            const row=action('',()=>start(friend,'friend'),'match-friend-row');row.dataset.matchFriend=friend.id;
            const info=el('span','friend-info');info.append(el('strong','',friend.name),el('small','social-muted','@'+friend.handle));
            row.append(renderAccountAvatar(friend.name,friend.id),info,el('span','','対戦する ›'));root.append(row);
          }
        }else{
          const random=action('ランダムマッチ',()=>{this.lobby='random';draw();},'match-mode random');
          random.dataset.matchRandom='';random.append(el('small','','初級〜達人・24〜48枚'));
          const friends=action('フレンドマッチ',()=>{this.lobby='friends';draw();},'match-mode friends');
          friends.dataset.matchFriends='';friends.append(el('small','','24枚・友達と気軽に対戦'));
          root.append(random,friends);
        }
        root.append(el('p','memo-record',statsLine(stats,this.lobby==='friends'?FRIEND_PUZZLE_SIZE:this.level.size)));
        schedule();return;
      }
      const puzzle=this.round;
      const reviewing = puzzle.hasMismatch;
      const visibleTurn = reviewing ? (puzzle.turn === 'player' ? 'npc' : 'player') : puzzle.turn;
      const activeName = visibleTurn === 'player' ? 'あなた' : opponent.name;
      if(puzzle.completed&&!this.savedRound)this.savedRound=model.recordPuzzle(puzzle.moves,puzzle.outcome,{size:puzzle.size,points:puzzle.playerPoints});
      const current=model.installedAppState;
      root.append(el('p','social-muted',(this.mode==='random'?'ランダムマッチ / '+this.level.label:'フレンドマッチ')+' / '+puzzle.size+'枚'));
      const scores=el('div','duel-scores');
      for(const [side,name,score,pairs] of [['player','あなた',puzzle.playerPoints,puzzle.playerScore],['npc',opponent.name,puzzle.npcPoints,puzzle.npcScore]] as const){
        const card=el('div','duel-score '+side+(visibleTurn===side&&!puzzle.completed?' active':''));
        if(side==='npc')card.dataset.opponent=opponent.id;
        card.append(el('span','',name),el('strong','',String(score)),el('small','','pt / '+pairs+'組'+(puzzle.combo(side)>=2?' / '+puzzle.combo(side)+'連コンボ':'')));scores.append(card);
      }
      root.append(scores);
      const turn=el('p','duel-turn',puzzle.completed?({win:'あなたの勝ち！',lose:opponent.name+'の勝ち！',draw:'引き分け！'}[puzzle.outcome])
        : reviewing ? activeName + 'のカード：絵柄が違います' : activeName + 'の番'+(puzzle.chargeActor===visibleTurn?' ・チャージ中':''));
      turn.dataset.puzzleTurn=puzzle.completed?'finished':reviewing?'review':puzzle.turn;
      turn.setAttribute('role','status');root.append(turn);
      const feedback=puzzle.feedback;
      if(feedback)root.append(el('p','memo-feedback',(feedback.actor==='player'?'あなた':opponent.name)+'：'+feedback.text));
      const tools=el('div','memo-tools');
      const charge=action(puzzle.chargeActor==='player'?'チャージ中':puzzle.chargeAvailable('player')?'リンクチャージ（残り1回）':'リンクチャージ使用済み',()=>{if(puzzle.charge('player'))draw();},'memo-charge');
      charge.dataset.puzzleCharge='';charge.disabled=!puzzle.canCharge('player');
      tools.append(charge,el('small','','成功 +3 pt / 失敗 相手 +2 pt　　★ 3 pt'));
      root.append(tools);
      const board=el('div','puzzle-board');
      board.tabIndex=-1;board.dataset.size=String(puzzle.size);board.dataset.mode=this.mode;
      if(this.mode==='random')board.dataset.difficulty=this.level.id;
      puzzle.tiles.forEach((value,i)=>{
        const owner=puzzle.owner(i),visible=puzzle.visible(i);
        const tile=action(visible?symbols[value]:'？',()=>{if(!reviewing&&puzzle.flip(i,'player'))draw();},'puzzle-tile'+(visible?' revealed':'')+(owner?' matched '+owner:'')+(visible&&value===0?' gold':''));
        tile.dataset.puzzleTile=String(i);if(owner)tile.dataset.owner=owner;
        tile.disabled=!!owner||reviewing||puzzle.turn!=='player'||puzzle.firstCard===i||puzzle.completed;
        tile.setAttribute('aria-label',visible?'カード '+(i+1)+'：'+symbols[value]:'カード '+(i+1)+' をめくる');board.append(tile);
      });
      root.append(board);
      if(restoreBoardFocus){
        const available = [...board.querySelectorAll<HTMLButtonElement>('button:enabled')];
        (available.find(tile => tile.dataset.puzzleTile === focusedTile) ?? available[0] ?? board).focus({preventScroll:true});
      }
      if(puzzle.completed){
        const rematch=action('もう一度対戦',()=>start(opponent,this.mode),'social-primary');rematch.dataset.puzzleRestart='';root.append(rematch);
      }
      const lobby=action('対戦メニューへ',()=>{this.opponent=undefined;this.lobby='main';root.closest('.smartphone-body')?.scrollTo({top:0});draw();});lobby.dataset.matchLobby='';root.append(lobby);
      root.append(el('p','memo-record',statsLine(current,puzzle.size)));
      schedule();
    };
    draw();return root;
  }
}
