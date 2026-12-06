import type { PhoneModel } from '../phone/model';
import { SOCIAL_TOPICS, RANDOM_OPPONENTS, OpponentPuzzle, type Audience, type StoreAppId, type TopicId, type PuzzleOpponent, type FriendAccount } from '../phone/installed-apps';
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

function photo(id: TopicId, seed=0): HTMLElement {
  const art=el('div','social-photo photo-'+id);art.setAttribute('role','img');art.setAttribute('aria-label',topic(id).title);
  // Deterministic local pixel-art scenes, with differing light, composition and objects.
  const palette=['#a7d5eb','#eeb3a0','#b1c9b7','#b7c4e9','#f4d2a2','#9cc3d4'];
  const sky=palette[seed%palette.length], shift=seed%17, accent=['#d27369','#729e83','#ddbd64','#8877a8','#678dab'][Math.floor(seed/7)%5];
  const rect=(x:number,y:number,w:number,h:number,fill:string)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+fill+'"/>';
  const circ=(x:number,y:number,r:number,fill:string)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'"/>';
  const tree=(x:number,y:number)=>rect(x+9,y+15,7,31,'#805f42')+rect(x,y+4,26,23,'#62966b')+rect(x+4,y,18,9,'#82b976');
  let shapes=rect(0,0,160,100,sky);
  const clouds=rect(5+shift,10,28,8,'#fff5df')+rect(92-shift,19,37,8,'#fff5df')+circ(132-shift,15,8,'#ffe6a0');
  const ground=rect(0,65,160,35,'#9cba7a');
  switch(id){
    case 'park': case 'flowers':
      shapes+=clouds+ground+tree(8+shift,24)+tree(121-shift,19)+ '<path fill="#dfc7a3" d="M75 65h17l38 35H37z"/>';
      for(let i=0;i<10;i++)shapes+=rect((i*17+shift)%152,77+(i*7+seed)%18,5,5,i%2?accent:'#f2dc80');
      if(id==='park')shapes+=rect(36,65,31,6,'#a97b54')+rect(40,71,4,9,'#71533e')+rect(59,71,4,9,'#71533e');
      break;
    case 'town': case 'train':
      shapes+=clouds+rect(0,69,160,31,'#bfc8c4')+rect(0,87,160,13,'#69747d');
      for(let i=0;i<4;i++){
        const x=i*40+2,y=22+(seed+i*11)%19;
        shapes+=rect(x,y,36,72-y,['#e8ccac','#dfaa99','#e9e0bc','#c3b4ac'][(i+seed)%4])+rect(x,y+8,36,5,i%2?accent:'#9d7c68');
        for(let j=0;j<2;j++)shapes+=rect(x+6+j*14,y+18,10,13,'#6b9aa6');
      }
      if(id==='train')shapes+=rect(8,59,144,22,'#e5e8e7')+rect(8,73,144,4,accent)+rect(0,81,160,3,'#594f48')+Array.from({length:7},(_,i)=>rect(15+i*20,63,14,9,'#648393')).join('');
      break;
    case 'study':case 'books':
      shapes=rect(0,0,160,100,'#b98e70')+rect(17+shift,11,76,77,'#fff1cf')+rect(55+shift,11,2,77,'#c5b69b');
      for(let i=0;i<7;i++)shapes+=rect(24+shift,20+i*9,25,1,'#a4b0b1')+rect(63+shift,20+i*9,24,1,'#a4b0b1');
      shapes+=rect(111-shift,15,8,65,accent)+rect(111-shift,80,8,8,'#f0d5ad')+rect(130,40,18,21,'#e7a564');
      if(id==='books')shapes+=rect(19,68,53,25,accent)+rect(23,72,45,3,'#f4e6c5');
      break;
    case 'food':case 'cafe':
      shapes=rect(0,0,160,100,seed%2?'#cda17b':'#bda38e')+circ(67+shift,51,35,'#f8eedb')+circ(67+shift,51,30,'#e2dbc8');
      if(id==='cafe'){shapes+=circ(68+shift,51,23,'#fdf9ef')+circ(68+shift,51,17,'#98694d')+circ(68+shift,51,6,'#e3b58b')+rect(91+shift,45,11,12,'#fdf9ef');}
      else{shapes+=rect(38+shift,33,28,36,'#e9d8b0')+rect(69+shift,31,19,18,accent)+rect(70+shift,53,18,17,'#75a45e')+rect(46+shift,37,13,7,'#c68a52');}
      shapes+=rect(121,20,3,65,'#675448')+rect(128,20,3,65,'#675448');break;
    case 'sky':case 'sea':
      shapes+=clouds+rect(0,61,160,39,id==='sea'?'#6499b2':'#a3bd85');
      if(id==='sea'){shapes+=rect(0,87,160,13,'#e5c59a');for(let i=0;i<7;i++)shapes+=rect((i*23+shift)%144,66+(i*5)%20,15,2,'#d0e6df');}
      else shapes+=tree(12+shift,61)+tree(130-shift,65);
      break;
    case 'sports':
      shapes+=clouds+rect(0,45,160,55,'#70a27b')+'<path stroke="#e5e9cc" fill="none" d="M14 53h132v40H14zM80 53v40"/>'+circ(80,73,15,'#89b28a')+circ(48+shift,70,8,'#f8f2dd')+rect(45+shift,67,6,6,'#46535d');
      break;
    case 'pet':
      shapes=rect(0,0,160,100,'#cbbca0')+rect(0,65,160,35,'#aa8f79')+rect(22,31,116,52,accent);
      const x=53+shift;
      shapes+=rect(x,29,50,40,'#d9b88e')+rect(x+2,19,15,16,'#b88b66')+rect(x+33,19,15,16,'#b88b66')+rect(x+12,44,5,5,'#4b413a')+rect(x+33,44,5,5,'#4b413a')+rect(x+22,54,6,4,'#6d5546')+rect(x+13,69,8,7,'#f0d7aa')+rect(x+32,69,8,7,'#f0d7aa');break;
  }
  art.innerHTML='<svg viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true" shape-rendering="crispEdges">'+shapes+'</svg>';
  return art;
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
  const storyRows=()=>ownStory?model.socialStories.map(story=>({author:'自分',topic:story.topic,seed:story.id,caption:topic(story.topic).caption,time:'あなたのストーリー',audience:model.socialAudience(story.audience)})):
    model.socialStoryFeed.map(story=>({...story,audience:'public' as Audience}));
  const render=()=>{
    root.replaceChildren(); const state=model.installedAppState;
    if(storyIndex>=0){
      const rows=storyRows(); const story=rows[storyIndex];
      if(!story){storyIndex=-1;render();return;}
      const view=el('div','story-view');view.dataset.storyViewer='';
      const progress=el('div','story-progress');
      for(let i=0;i<rows.length;i++)progress.append(el('span',i<=storyIndex?'seen':''));
      const header=el('header','story-header');header.append(el('span','',story.author),el('small','',story.time),action('×',()=>{storyIndex=-1;render();},'story-close'));
      view.append(progress,header,photo(story.topic,story.seed),el('p','story-caption',story.caption));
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
      const renderPreview=()=>preview.replaceChildren(photo(selected),el('p','',topic(selected).caption));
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
      profile.append(action('‹ 戻る',()=>{selectedFriend=undefined;render();}),el('div','profile-avatar',friend.avatar),el('h2','',friend.name),el('p','social-muted','@'+friend.handle),el('p','',friend.bio),el('p','',posts.length+' 投稿'));
      const saved=posts.find(post=>state.following.includes(post.id));
      if(posts.length){const follow=action(saved?'フォロー中':'フォロー',member(()=>{model.followSocialAuthor(saved?.id??posts[0].id);render();}),'social-primary');follow.dataset.friendFollow=friend.id;profile.append(follow);}
      root.append(profile);
      for(const post of posts){const item=el('article','social-post');item.append(photo(post.topic,post.seed),el('p','',post.caption));root.append(item);}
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
        const mine=el('div','story-item'), circle=action('自',()=>{ownStory=true;storyIndex=0;render();},'story-ring');circle.dataset.ownStory='';
        mine.append(circle,el('span','','自分'));stories.append(mine);
      }
      model.socialStoryFeed.forEach((story,i)=>{
        const item=el('div','story-item'),circle=action('',()=>{ownStory=false;storyIndex=i;render();},'story-ring');
        circle.dataset.storyIndex=String(i);circle.setAttribute('aria-label',story.author+'のストーリー');
        circle.append(photo(story.topic,story.seed));item.append(circle,el('span','',story.author));stories.append(item);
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
        row.append(el('span','social-avatar',friend.avatar),info,el('span','social-muted','プロフィール ›'));friends.append(row);
      }
      root.append(friends);
    }else if(tab==='mine'){
      const profile=el('section','sns-profile');profile.append(el('div','profile-avatar','自'),el('h2','','自分'),el('p','',state.posts.length+' 投稿　'+state.following.length+' フォロー中'));
      if(!model.appHasAccount('picdays')){
        const create=action('アカウントを作成',openRegistration,'social-primary');
        create.dataset.socialRegister='';profile.append(create);
      }
      root.append(profile);
      if(!state.posts.length)root.append(el('p','social-empty','まだ投稿がありません。'));
      for(const post of state.posts){
        const item=el('article','social-post');item.dataset.postId=String(post.id);item.dataset.effectiveAudience=model.socialAudience(post.audience);
        item.append(el('div','social-author','自分 · '+audienceLabels[model.socialAudience(post.audience)]),photo(post.topic),el('p','',topic(post.topic).caption),action('削除',()=>{model.deleteSocialPost(post.id);render();},'social-delete'));root.append(item);
      }
    }else{
      const all=model.socialFeed;
      const followed=new Set(all.filter(post=>state.following.includes(post.id)).map(post=>post.author));
      const feed=tab==='following'?all.filter(post=>followed.has(post.author)):all;
      if(!feed.length)root.append(el('p','social-empty','気になる投稿の人をフォローしてみよう。'));
      const list=el('div','sns-feed');list.dataset.feedTotal=String(feed.length);
      for(const post of feed.slice(0,limit)){
        const item=el('article','social-post');item.dataset.feedPost=post.id;
        const head=el('header','social-author'),avatar=el('span','social-avatar',post.avatar);
        avatar.style.background=['#e6d7ef','#d6e5ef','#dfe8d0','#f4dfd0'][post.seed%4];
        const isFollowing=followed.has(post.author), saved=all.find(p=>p.author===post.author&&state.following.includes(p.id));
        const follow=action(isFollowing?'フォロー中':'フォロー',member(()=>{model.followSocialAuthor(saved?.id??post.id);render();}));
        follow.dataset.socialFollow=post.id;follow.setAttribute('aria-pressed',String(isFollowing));const friend=model.friendAccounts.find(person=>person.id===post.authorId);
        const author=friend?action(post.author,()=>{selectedFriend=friend;render();},'sns-author-link'):el('span','',post.author);
        if(friend)author.dataset.friendAccount=friend.id;
        head.append(avatar,author,follow);
        item.append(head,photo(post.topic,post.seed));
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

const symbols=['★','●','▲','◆','☀','♥'] as const;
const PUZZLE_PACING_MS = { beforeFirstCard: 750, beforeSecondCard: 1100, reviewMismatch: 1400 };

export class ClassPuzzleView {
  private round=new OpponentPuzzle();
  private opponent?:PuzzleOpponent;
  private mode:'random'|'friend'='random';
  private lobby:'main'|'friends'='main';
  private savedRound=false;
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
        const next=round.chooseNpcCard();
        if(next!==undefined){round.flip(next,'npc');draw();}
      },delay);
    };
    const start=(opponent:PuzzleOpponent,mode:'random'|'friend')=>{
      this.opponent=opponent;this.mode=mode;this.round=new OpponentPuzzle(Math.random,opponent.puzzleMemory);this.savedRound=false;draw();
    };
    const draw=()=>{
      const stats=model.installedAppState;
      const focused = document.activeElement;
      const restoreBoardFocus = focused instanceof HTMLElement && root.contains(focused) && !!focused.closest('.puzzle-board');
      const focusedTile = restoreBoardFocus ? focused.dataset.puzzleTile : undefined;
      root.replaceChildren();
      const heading=el('header','duel-heading');heading.append(el('h1','','クラスパズル'));
      const settings=action('⚙',()=>model.navigate('preferences'),'sns-icon-button');settings.setAttribute('aria-label','クラスパズルの設定');settings.dataset.appPreferences='class-puzzle';heading.append(settings);root.append(heading);
      const opponent=this.opponent;
      if(!opponent){
        root.append(el('p','social-muted','同じ絵柄を見つけて、相手より多くのペアを集めよう。'));
        if(this.lobby==='friends'){
          root.append(action('‹ 戻る',()=>{this.lobby='main';draw();}),el('h2','','フレンドマッチ'));
          if(!model.friendAccounts.length)root.append(el('p','social-empty','フレンドがまだいません。友達からの招待や連絡先交換を待とう。'));
          for(const friend of model.friendAccounts){
            const row=action('',()=>start(friend,'friend'),'match-friend-row');row.dataset.matchFriend=friend.id;
            const info=el('span','friend-info');info.append(el('strong','',friend.name),el('small','social-muted','@'+friend.handle));
            row.append(el('span','social-avatar',friend.avatar),info,el('span','','対戦する ›'));root.append(row);
          }
        }else{
          const random=action('ランダムマッチ',()=>start(RANDOM_OPPONENTS[Math.floor(Math.random()*RANDOM_OPPONENTS.length)],'random'),'match-mode random');
          random.dataset.matchRandom='';random.append(el('small','','相手を探して対戦'));
          const friends=action('フレンドマッチ',()=>{this.lobby='friends';draw();},'match-mode friends');
          friends.dataset.matchFriends='';friends.append(el('small','','友達と対戦'));
          root.append(random,friends);
        }
        const matches=stats.matches??{win:0,lose:0,draw:0};
        root.append(el('p','social-muted','対戦成績　'+matches.win+'勝 '+matches.lose+'敗 '+matches.draw+'分'));
        schedule();return;
      }
      const puzzle=this.round;
      const reviewing = puzzle.hasMismatch;
      const visibleTurn = reviewing ? (puzzle.turn === 'player' ? 'npc' : 'player') : puzzle.turn;
      const activeName = visibleTurn === 'player' ? 'あなた' : opponent.name;
      if(puzzle.completed&&!this.savedRound)this.savedRound=model.recordPuzzle(puzzle.moves,puzzle.outcome);
      const current=model.installedAppState;
      root.append(el('p','social-muted',this.mode==='random'?'ランダムマッチ':'フレンドマッチ'));
      const scores=el('div','duel-scores');
      for(const [side,name,score] of [['player','あなた',puzzle.playerScore],['npc',opponent.name,puzzle.npcScore]] as const){
        const card=el('div','duel-score '+side+(visibleTurn===side&&!puzzle.completed?' active':''));
        if(side==='npc')card.dataset.opponent=opponent.id;
        card.append(el('span','',name),el('strong','',String(score)),el('small','','組'));scores.append(card);
      }
      root.append(scores);
      const turn=el('p','duel-turn',puzzle.completed?({win:'あなたの勝ち！',lose:opponent.name+'の勝ち！',draw:'引き分け！'}[puzzle.outcome])
        : reviewing ? activeName + 'のカード：絵柄が違います' : activeName + 'の番');
      turn.dataset.puzzleTurn=puzzle.completed?'finished':reviewing?'review':puzzle.turn;
      turn.setAttribute('role','status');root.append(turn);
      const board=el('div','puzzle-board');
      board.tabIndex=-1;
      puzzle.tiles.forEach((value,i)=>{
        const owner=puzzle.owner(i),visible=puzzle.visible(i);
        const tile=action(visible?symbols[value]:'？',()=>{if(!reviewing&&puzzle.flip(i,'player'))draw();},'puzzle-tile'+(visible?' revealed':'')+(owner?' matched '+owner:''));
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
      const lobby=action('対戦メニューへ',()=>{this.opponent=undefined;this.lobby='main';draw();});lobby.dataset.matchLobby='';root.append(lobby);
      const matches=current.matches??{win:0,lose:0,draw:0};
      root.append(el('p','social-muted','対戦成績　'+matches.win+'勝 '+matches.lose+'敗 '+matches.draw+'分'));
      schedule();
    };
    draw();return root;
  }
}
