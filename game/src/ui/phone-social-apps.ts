import type { PhoneModel } from '../phone/model';
import { SOCIAL_TOPICS, RANDOM_OPPONENTS, OpponentPuzzle, RANDOM_PUZZLE_LEVELS, FRIEND_PUZZLE_SIZE, friendPuzzleTuning, type PuzzleLevel, type PuzzleSize, type Audience, type TopicId, type PuzzleOpponent, type FriendAccount } from '../phone/installed-apps';
import { renderAccountAvatar, renderPicdaysPhoto } from './picdays-art';
import { publicAccount } from '../phone/picdays-catalog';
import { renderFestivalPhoto, renderSavedFestivalPhoto } from './event-evidence-view';
import { picDaysNickname } from '../phone/picdays-story';
import { renderPicDaysProfileSummary, renderPicDaysProfileEditor, renderPicDaysTrip, renderPicDaysInbox, type PicDaysStoryScene } from './phone-picdays-story';
import { renderAppPassword } from './phone-settings';
import './phone-social-apps.css';
import './memolink.css';
import { memoCardArt, memoCardName } from './memolink-art';
import { renderMemoLinkTutorial } from './memolink-tutorial';
import { playerCallName } from '../core/player-name';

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

function photo(id:TopicId,seed=0,caption='',author='自分',authorId?:string):HTMLElement {
  return renderPicdaysPhoto(id,seed,caption,topic(id).title,author,authorId);
}

export { renderAppStore } from './phone-app-store';

export function renderPicDays(model: PhoneModel, storyScene: () => PicDaysStoryScene | undefined = () => undefined): HTMLElement {
  const root=el('section','social-app picdays');root.dataset.socialApp='';
  let selectedFriend:FriendAccount|undefined;
  /** お友達以外の投稿者（公式アカウントなど）のプロフィールを開いているとき、その表示名。 */
  let selectedAuthor:string|undefined;
  let tab:'feed'|'mine'|'following'|'friends'='feed', composer:'post'|'story'|null=null, limit=12;
  let storyIndex=-1, ownStory=false, signup=false;
  let receipt = '';
  let editProfile = false, festivalComposer = false, inbox = false;
  /** 友達タブの検索語。名前か ID（@は付けても付けなくてもよい）。 */
  let friendQuery: string | undefined;
  const openRegistration=()=>{
    signup=false;
    root.replaceChildren(renderAppPassword(model,'picdays','create',()=>{selectedFriend=undefined;tab='feed';render();},render));
  };
  // アカウントがないうちは見るだけ。いいね・フォロー・投稿を押したらアカウント作成を案内する。
  const member=(run:()=>void)=>()=>{if(model.appHasAccount('picdays'))run();else{signup=true;render();}};
  // 自分の表示名。プロフィールで付けたニックネーム（旧セーブは従来の名前）。内部IDは 'self' のまま。
  const selfNameNow=()=>{const profile=model.installedAppState.picDaysProfile;return profile?picDaysNickname(profile):'自分';};
  const storyRows=()=>ownStory?model.socialStories.map(story=>({author:selfNameNow(),authorId:'self',topic:story.topic,seed:story.id,caption:topic(story.topic).caption,time:'あなたのストーリー',audience:model.socialAudience(story.audience)})):
    model.socialStoryFeed.map(story=>({...story,audience:'public' as Audience}));
  const render=()=>{
    root.replaceChildren(); const state=model.installedAppState;
    const selfName=selfNameNow();
    const scene = storyScene();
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
    const messages = action(scene?.dm === 'pending' ? '✉ 1' : '✉', member(() => { inbox=true; render(); }), 'sns-icon-button');
    messages.dataset.picdaysMessages = ''; messages.setAttribute('aria-label', 'PicDaysのメッセージ');
    top.append(el('h1','picdays-logo','PicDays'),post,messages,settings);root.append(top);
    if (inbox) {
      root.append(renderPicDaysInbox(scene ?? {}, () => { inbox=false; render(); }, render)); return;
    }
    if (editProfile) {
      root.append(renderPicDaysProfileEditor(model, () => { editProfile=false; tab='mine'; receipt='プロフィールを保存しました。'; render(); },
        () => { editProfile=false; render(); })); return;
    }
    if (festivalComposer) {
      const options = { audience: model.socialPrivacy.posts === 'public' ? 'public' as const : 'friends' as const, privateAccount: model.socialPrivacy.privateAccount };
      root.append(renderFestivalPhoto((_choice, photo) => {
        if (!scene?.festival || !model.publishPicDaysFestivalPhoto(photo)) return;
        festivalComposer=false; composer=null; tab='mine'; receipt='文化祭の写真を投稿しました。'; render();
      }, options), action('キャンセル', () => { festivalComposer=false; render(); })); return;
    }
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
      if (kind === 'post' && scene?.festival && !state.picDaysFestivalPhoto) {
        const festival=action('文化祭の写真',()=>{festivalComposer=true;render();},'social-primary');
        festival.dataset.picdaysFestivalCompose=''; form.append(festival);
      }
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
    if(selectedAuthor){
      // アイコンや名前を押した投稿者のプロフィール（2026-12-08 のテストプレイの指摘）。投稿を一覧し、ここからフォローできる。
      const name=selectedAuthor,posts=model.socialFeed.filter(post=>post.author===name),known=publicAccount(name);
      const profile=el('section','sns-profile');profile.dataset.authorProfile=name;
      profile.append(action('‹ 戻る',()=>{selectedAuthor=undefined;render();}),renderAccountAvatar(name,posts[0]?.authorId,'profile-avatar'),el('h2','',name),
        ...(known?[el('p','social-muted',known.kind)]:[]),el('p','',posts.length+' 投稿'));
      const saved=posts.find(post=>state.following.includes(post.id));
      if(posts.length){const follow=action(saved?'フォロー中':'フォロー',member(()=>{model.followSocialAuthor(saved?.id??posts[0].id);render();}),'social-primary');
        follow.dataset.authorFollow=name;follow.setAttribute('aria-pressed',String(!!saved));profile.append(follow);}
      root.append(profile);
      for(const post of posts){const item=el('article','social-post');item.append(photo(post.topic,post.seed,post.caption,post.author,post.authorId),el('p','',post.caption));root.append(item);}
      return;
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
      if (scene?.profile && model.appHasAccount('picdays')) {
        const progress=model.picDaysProgress;
        const guide=el('section','social-compose');
        if (!progress.profileChoice) guide.append(el('p','','プロフィールを設定すると、友達があなたを見つけやすくなります。'),
          action('プロフィールを編集',()=>{editProfile=true;render();},'social-primary'));
        else if (!progress.followedAoi) guide.append(el('p','','アオイとつながろう。'),
          action('友達を探す',()=>{tab='friends';render();},'social-primary'));
        if (guide.childElementCount) root.append(guide);
      }
      if (scene?.festival && !state.picDaysFestivalPhoto) {
        const festival=el('section','social-compose');
        festival.append(el('p','','アオイ：文化祭の写真、PicDaysで共有しよう！'),
          action('文化祭の写真を投稿する',member(()=>{festivalComposer=true;render();}),'social-primary'));
        root.append(festival);
      }
      if (scene?.trip) root.append(renderPicDaysTrip(model,scene));
      const stories=el('div','sns-stories');stories.dataset.storyStrip='';
      const add=action('＋',member(()=>{receipt='';composer='story';render();}),'story-add');add.dataset.storyAdd='';
      const own=el('div','story-item');own.append(add,el('span','','ストーリー'));stories.append(own);
      if(model.socialStories.length){
        const mine=el('div','story-item'), circle=action('',()=>{ownStory=true;storyIndex=0;render();},'story-ring');circle.dataset.ownStory='';
        circle.append(renderAccountAvatar(selfName,'self'));mine.append(circle,el('span','',selfName));stories.append(mine);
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
      friends.append(el('h2','','友達のアカウント'));
      // 名前か ID で検索して見つける。アオイとつながる手順の間は、一覧から選ぶだけにせず検索させる。
      const search=el('form','friend-search');search.dataset.friendSearch='';
      const input=el('input');input.type='search';input.placeholder='名前かIDで検索';input.value=friendQuery??'';input.dataset.friendSearchInput='';
      input.setAttribute('aria-label','友達を名前かIDで検索');
      const go=el('button','social-primary','検索');go.type='submit';
      search.addEventListener('submit',event=>{event.preventDefault();friendQuery=input.value.trim();render();});
      search.append(input,go);friends.append(search);
      const guided=!!scene?.profile&&model.appHasAccount('picdays')&&!model.picDaysProgress.followedAoi;
      const word=(friendQuery??'').replace(/^@/,'').toLowerCase();
      const found=word?model.friendAccounts.filter(friend=>friend.name.toLowerCase().includes(word)||friend.handle.toLowerCase().includes(word)):guided?[]:model.friendAccounts;
      if(guided&&!word)friends.append(el('p','social-muted','アオイから聞いた名前かIDを入れて、検索しよう。'));
      else if(!model.friendAccounts.length)friends.append(el('p','social-empty','友達と連絡先を交換すると、ここからアカウントを見つけられます。'));
      else if(!found.length)friends.append(el('p','social-empty','見つかりませんでした。名前かIDを確かめてね。'));
      for(const friend of found){
        const row=action('',()=>{selectedFriend=friend;render();},'friend-profile-row');row.dataset.friendAccount=friend.id;
        const info=el('span','friend-info');info.append(el('strong','',friend.name),el('small','social-muted','@'+friend.handle));
        row.append(renderAccountAvatar(friend.name,friend.id),info,el('span','social-muted','プロフィール ›'));friends.append(row);
      }
      root.append(friends);
    }else if(tab==='mine'){
      const profile=el('section','sns-profile');
      const festivalPhoto = scene?.dm === 'consult' ? undefined : state.picDaysFestivalPhoto;
      profile.append(renderAccountAvatar(selfName,'self','profile-avatar'),el('h2','',selfName),el('p','',(state.posts.length+Number(!!festivalPhoto))+' 投稿　'+state.following.length+' フォロー中'));
      if (model.appHasAccount('picdays')) {
        const edit = action('プロフィールを編集',()=>{editProfile=true;render();});edit.dataset.picdaysProfileEdit='';
        profile.append(renderPicDaysProfileSummary(model),edit);
      }
      if(!model.appHasAccount('picdays')){
        const create=action('アカウントを作成',openRegistration,'social-primary');
        create.dataset.socialRegister='';profile.append(create);
      }
      root.append(profile);
      if (festivalPhoto) root.append(renderSavedFestivalPhoto({ ...festivalPhoto, audience: model.socialPrivacy.privateAccount ? 'friends' : festivalPhoto.audience }));
      if(!state.posts.length&&!festivalPhoto)root.append(el('p','social-empty','まだ投稿がありません。'));
      for(const post of state.posts){
        const item=el('article','social-post');item.dataset.postId=String(post.id);item.dataset.effectiveAudience=model.socialAudience(post.audience);
        const author=el('div','social-author');author.append(renderAccountAvatar(selfName,'self'),el('span','',selfName+' · '+audienceLabels[model.socialAudience(post.audience)]));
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
        // アイコンと名前のどちらを押しても、その人のプロフィールへ行ける。
        const openProfile=()=>{if(friend)selectedFriend=friend;else selectedAuthor=post.author;render();};
        const author=action(post.author,openProfile,'sns-author-link');
        if(friend)author.dataset.friendAccount=friend.id;else author.dataset.authorLink=post.author;
        const avatarButton=action('',openProfile,'sns-avatar-link');avatarButton.append(avatar);
        avatarButton.setAttribute('aria-label',post.author+'のプロフィール');avatarButton.dataset.authorAvatar=post.authorId??post.author;
        const identity=el('div','picdays-author-identity');identity.append(author);
        if(known)identity.append(el('small','social-muted',known.kind));
        head.append(avatarButton,identity,follow);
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
      const b=action('',()=>{tab=id;friendQuery=undefined;selectedFriend=undefined;selectedAuthor=undefined;limit=12;receipt='';render();});b.dataset.socialTab=id;b.setAttribute('aria-pressed',String(tab===id));b.append(el('span','',symbol),el('small','',label));tabs.append(b);
    }
    root.append(tabs);
  };
  // アカウントがないうちの最初の起動は、フィードや友達一覧ではなくアカウント作成画面から始める。
  if(!model.appHasAccount('picdays'))openRegistration();else render();
  return root;
}

const memoRecord=(stats:PhoneModel['installedAppState'],size?:PuzzleSize):HTMLElement=>{
  const matches=stats.matches??{win:0,lose:0,draw:0};
  const rank=matches.win>=30?'マスター':matches.win>=10?'エキスパート':matches.win>=3?'チャレンジャー':'ルーキー';
  const record=el('section','memo-record');
  const heading=el('div','memo-record-heading');heading.append(el('span','','PLAYER RECORD'),el('strong','',rank));
  record.append(heading);
  const numbers=el('div','memo-record-numbers');
  for(const [label,value] of [['勝利',String(matches.win)],['敗北',String(matches.lose)],['引分',String(matches.draw)],['連勝',String(stats.memoLink?.streak??0)]]){
    const item=el('div','memo-record-item');item.append(el('strong','',value),el('small','',label));numbers.append(item);
  }
  record.append(numbers,el('p','memo-record-best','最高 '+(stats.memoLink?.bestStreak??0)+'連勝'+(size?'　/　'+size+'枚 ベスト '+(stats.memoLink?.bestPoints[size]??'—')+' pt':'')));
  return record;
};
const PUZZLE_PACING_MS = { beforeFirstCard: 750, beforeSecondCard: 1100, reviewMismatch: 1400 };

export class ClassPuzzleView {
  private round=new OpponentPuzzle();
  private opponent?:PuzzleOpponent;
  private mode:'random'|'friend'='random';
  private lobby:'main'|'random'|'friends'|'ranking'='main';
  private savedRound=false;
  private level:PuzzleLevel=RANDOM_PUZZLE_LEVELS[1];
  private timer?: number;

  pause(): void {
    window.clearTimeout(this.timer);
    this.timer = undefined;
  }

  render(model:PhoneModel):HTMLElement{
    const root=el('section','social-app puzzle-app');root.dataset.puzzleApp='';
    let previousRound:OpponentPuzzle|undefined;
    let previousVisible=new Set<number>();
    let previousMatched=new Set<number>();
    let previousFeedback:OpponentPuzzle['feedback'];
    let previousFinished=false;
    let replayTutorial=false;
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
        ? new OpponentPuzzle(Math.random,opponent.puzzleMemory,FRIEND_PUZZLE_SIZE,friendPuzzleTuning(opponent))
        : new OpponentPuzzle(Math.random,this.level.memory+Math.sign(opponent.puzzleMemory-6),this.level.size,this.level);
      this.savedRound=false;
      root.closest('.smartphone-body')?.scrollTo({top:0});
      draw();
    };
    const draw=()=>{
      const stats=model.installedAppState;
      const scroller=root.closest<HTMLElement>('.smartphone-body');
      const scrollTop=scroller?.scrollTop??0;
      const focused = document.activeElement;
      const restoreBoardFocus = focused instanceof HTMLElement && root.contains(focused) && !!focused.closest('.puzzle-board');
      const focusedTile = restoreBoardFocus ? focused.dataset.puzzleTile : undefined;
      root.replaceChildren();
      root.dataset.memoView=this.opponent?'battle':this.lobby;
      const heading=el('header','duel-heading');
      const brand=el('div','memo-brand');brand.append(memoCardArt(),el('h1','','メモリンク'));heading.append(brand);
      const settings=action('⚙',()=>model.navigate('preferences'),'sns-icon-button');settings.setAttribute('aria-label','メモリンクの設定');settings.dataset.appPreferences='class-puzzle';heading.append(settings);root.append(heading);
      const opponent=this.opponent;
      if(!opponent){
        if(!stats.memoLinkTutorialSeen||replayTutorial){
          root.dataset.memoView='tutorial';
          root.append(renderMemoLinkTutorial(()=>{
            if(!stats.memoLinkTutorialSeen&&!model.markMemoLinkTutorialSeen())return;
            replayTutorial=false;this.lobby='main';draw();
          }));
          schedule();return;
        }
        if(this.lobby==='main'){
          const hero=el('div','memo-hero');
          const cards=el('div','memo-hero-cards');
          for(const value of [4,0,1]){
            const card=el('div','memo-hero-card');card.append(memoCardArt(value));cards.append(card);
          }
          hero.append(cards,el('div','memo-wordmark','MEMOLINK'),el('p','memo-tagline','記憶をつなぎ、勝利をつかめ。'));
          root.append(hero);
        }
        const rules=el('details','memo-rules');rules.append(el('summary','','遊び方'),
          el('p','','同じ絵柄を2枚そろえると2 pt。★は3 pt。連続でそろえると2組目から毎回 +1 pt。外すと交代。'),
          el('p','','リンクチャージは各自1回。自分の番の1枚目をめくる前に使うと、次のペア成功で自分に +3 pt、失敗で相手に +2 pt。最後に得点の高い方が勝ち。'));
        const tutorial=action('操作ガイドをもう一度見る',()=>{replayTutorial=true;draw();});tutorial.dataset.memoTutorialReplay='';rules.append(tutorial);
        root.append(rules);
        if(this.lobby==='ranking'){
          root.append(action('‹ 戻る',()=>{this.lobby='main';draw();}),el('h2','','ランキング'),
            el('p','social-muted','24枚対戦 / 最高得点'));
          const own = stats.memoLinkPublic;
          const privacy = model.memoLinkPrivacy;
          const rows: {name:string;points:number;self?:boolean}[] = [
            {name:'SORA',points:36},{name:'Riku',points:31},{name:'Mugi',points:27},{name:'Nagi',points:22},{name:'Koto',points:16},
          ];
          if(privacy.ranking&&own)rows.push({name:playerCallName(),points:own.bestPoints,self:true});
          rows.sort((a,b)=>b.points-a.points);
          const list=el('div','memo-ranking-list');list.dataset.memoRankingList='';
          for(const [i,row] of rows.entries()){
            const entry=el('div','memo-ranking-row');
            if(row.self)entry.dataset.memoRankingSelf='';
            entry.append(el('strong','memo-ranking-place',String(i+1)),el('span','memo-ranking-name',row.name+(row.self&&row.name!=='あなた'?'（あなた）':'')),
              el('strong','memo-ranking-points',row.points+' pt'));
            list.append(entry);
          }
          root.append(list);
          if(privacy.ranking&&privacy.history&&own?.lastMatch){
            const match=own.lastMatch;
            const name=match.friendId==='haru'?'ハル':match.friendId==='aoi'?'アオイ':'ランダムマッチ';
            const profile=el('section','memo-record');profile.dataset.memoPublicHistory='';
            profile.append(el('h2','','公開プロフィール'),el('p','','直近の対戦：'+name+' / '+match.points+' pt'));
            root.append(profile);
          }
          if(!privacy.ranking)root.append(el('p','social-muted','ランキングへの参加はオフです。自分の成績は公開されません。'));
          else if(!own)root.append(el('p','social-muted','24枚対戦を終えるとランキングに成績が反映されます。'));
          else root.append(el('p','social-muted','ランキングは全プレイヤーが閲覧できます。'));
        }else if(this.lobby==='random'){
          root.append(action('‹ 戻る',()=>{this.lobby='main';draw();}),el('h2','','ランダムマッチ'));
          root.append(el('p','social-muted','難易度を選んで対戦開始'));
          const levels=el('div','memo-difficulty');levels.setAttribute('aria-label','難易度');
          for(const level of RANDOM_PUZZLE_LEVELS){
            const button=action('',()=>{
              this.level=level;
              start(RANDOM_OPPONENTS[Math.floor(Math.random()*RANDOM_OPPONENTS.length)],'random');
            },'memo-level');
            button.dataset.puzzleSize=String(level.size);button.dataset.puzzleDifficulty=level.id;
            const info=el('span','memo-level-info');info.append(el('strong','',level.label+'　'+level.size+'枚'));
            button.append(el('span','memo-level-emblem',String(RANDOM_PUZZLE_LEVELS.indexOf(level)+1)),info,el('span','memo-level-best','最高 '+(stats.memoLink?.bestPoints[level.size]??'—')+' pt'),el('span','','›'));
            levels.append(button);
          }
          root.append(levels);
        }else if(this.lobby==='friends'){
          root.append(action('‹ 戻る',()=>{this.lobby='main';draw();}),el('h2','','フレンドマッチ'),el('p','social-muted','24枚'));
          if(!model.friendAccounts.length)root.append(el('p','social-empty','フレンドがまだいません。友達からの招待や連絡先交換を待とう。'));
          for(const friend of model.friendAccounts){
            const row=action('',()=>start(friend,'friend'),'match-friend-row');row.dataset.matchFriend=friend.id;
            const info=el('span','friend-info');info.append(el('strong','',friend.name),el('small','social-muted','@'+friend.handle));
            row.append(renderAccountAvatar(friend.name,friend.id),info,el('span','','対戦する ›'));root.append(row);
          }
        }else{
          const random=action('ランダムマッチ',()=>{this.lobby='random';draw();},'match-mode random');
          random.dataset.matchRandom='';random.prepend(el('span','memo-mode-icon','VS'));random.append(el('small','','初級〜達人・24〜48枚'));
          const friends=action('フレンドマッチ',()=>{this.lobby='friends';draw();},'match-mode friends');
          friends.dataset.matchFriends='';friends.prepend(el('span','memo-mode-icon','✦'));friends.append(el('small','','24枚・友達と対戦'));
          const ranking=action('ランキング',()=>{this.lobby='ranking';draw();},'match-mode ranking');
          ranking.dataset.matchRanking='';ranking.prepend(el('span','memo-mode-icon','♛'));ranking.append(el('small','','24枚・最高得点'));
          root.append(random,friends,ranking);
        }
        root.append(memoRecord(stats,this.lobby==='friends'?FRIEND_PUZZLE_SIZE:undefined));
        schedule();return;
      }
      const puzzle=this.round;
      if(previousRound!==puzzle){
        previousRound=puzzle;previousVisible=new Set();previousMatched=new Set();previousFeedback=undefined;previousFinished=false;
      }
      const justFinished=puzzle.completed&&!previousFinished;
      const reviewing = puzzle.hasMismatch;
      const visibleTurn = reviewing ? (puzzle.turn === 'player' ? 'npc' : 'player') : puzzle.turn;
      const activeName = visibleTurn === 'player' ? 'あなた' : opponent.name;
      if(puzzle.completed&&!this.savedRound)this.savedRound=model.recordPuzzle(puzzle.moves,puzzle.outcome,{size:puzzle.size,points:puzzle.playerPoints},
        this.mode==='friend'&&(opponent.id==='haru'||opponent.id==='aoi')?opponent.id:undefined);
      const current=model.installedAppState;
      const hud=el('div','memo-hud');
      const meta=el('div','memo-match-meta');
      meta.append(el('span','memo-match-kind',this.mode==='random'?'ランダム / '+this.level.label:'フレンド'),el('span','','残り '+(puzzle.size/2-puzzle.playerScore-puzzle.npcScore)+'組'));
      hud.append(meta);
      const scores=el('div','duel-scores');
      for(const [side,name,score,pairs] of [['player','あなた',puzzle.playerPoints,puzzle.playerScore],['npc',opponent.name,puzzle.npcPoints,puzzle.npcScore]] as const){
        const card=el('div','duel-score '+side+(visibleTurn===side&&!puzzle.completed?' active':''));
        if(side==='npc')card.dataset.opponent=opponent.id;
        const identity=el('div','memo-duelist');
        if(side==='npc')identity.append(renderAccountAvatar(opponent.name,opponent.id,'memo-avatar'));
        else {const avatar=el('span','memo-avatar memo-player-avatar');avatar.append(memoCardArt());identity.append(avatar);}
        identity.append(el('span','memo-duelist-name',name));
        const points=el('div','memo-points');points.append(el('strong','',String(score)),el('span','','pt'));
        const detail=el('small','memo-duelist-detail',pairs+'組'+(puzzle.combo(side)>=2?' / '+puzzle.combo(side)+' COMBO':''));
        card.append(identity,points,detail);scores.append(card);
      }
      scores.append(el('span','memo-versus','VS'));hud.append(scores);
      const progress=el('div','memo-progress');
      for(const [side,pairs] of [['player',puzzle.playerScore],['npc',puzzle.npcScore]] as const){
        const bar=el('span','memo-progress-'+side);bar.style.width=String(pairs/(puzzle.size/2)*100)+'%';progress.append(bar);
      }
      progress.setAttribute('aria-label','獲得ペア：あなた '+puzzle.playerScore+'組、相手 '+puzzle.npcScore+'組');progress.setAttribute('role','img');hud.append(progress);
      const turn=el('p','duel-turn',puzzle.completed?({win:'あなたの勝ち！',lose:opponent.name+'の勝ち！',draw:'引き分け！'}[puzzle.outcome])
        : reviewing ? activeName + 'のカード：絵柄が違います' : activeName + 'の番'+(puzzle.chargeActor===visibleTurn?' ・チャージ中':''));
      turn.dataset.puzzleTurn=puzzle.completed?'finished':reviewing?'review':puzzle.turn;
      turn.setAttribute('role','status');
      turn.dataset.actor=visibleTurn;hud.append(turn);
      const feedback=puzzle.feedback;
      const reaction=el('p','memo-feedback',feedback?(feedback.actor==='player'?'あなた':opponent.name)+'：'+feedback.text:'カードを2枚めくって、同じ絵柄を探そう');
      if(feedback){
        reaction.dataset.result=feedback.text.startsWith('+')?'match':'miss';
        if(feedback.text.startsWith('+')&&puzzle.combo(feedback.actor)>=2)reaction.dataset.combo='true';
        if(feedback!==previousFeedback)reaction.classList.add('memo-feedback-new');
      }
      reaction.setAttribute('aria-live','polite');hud.append(reaction);previousFeedback=feedback;
      const tools=el('div','memo-tools');
      const charge=action(puzzle.chargeActor==='player'?'チャージ中':puzzle.chargeAvailable('player')?'リンクチャージ ×1':'チャージ使用済み',()=>{if(puzzle.charge('player'))draw();},'memo-charge');
      charge.prepend(el('span','memo-charge-gem','✦'));
      charge.dataset.puzzleCharge='';charge.disabled=!puzzle.canCharge('player');
      if(puzzle.chargeActor==='player')charge.dataset.charged='true';
      tools.append(charge,el('small','','成功 +3 / 失敗 相手 +2'));
      const help=el('details','memo-charge-help');
      const helpTitle=el('summary','','？');helpTitle.setAttribute('aria-label','リンクチャージの説明');
      help.append(helpTitle,el('p','','1試合に1回、自分の番で最初のカードをめくる前に使えます。次の2枚がそろえば自分に3 pt追加、外れれば相手に2 pt追加されます。'));
      help.addEventListener('toggle',()=>{if(help.open)help.querySelector('p')?.scrollIntoView({block:'nearest'});});
      tools.append(help);
      if(!puzzle.completed)hud.append(tools);
      root.append(hud);
      if(puzzle.completed){
        const result=el('section','memo-result');result.dataset.outcome=puzzle.outcome;
        if(justFinished)result.classList.add('memo-result-new');
        const mark=el('div','memo-result-mark');mark.append(memoCardArt(puzzle.outcome==='win'?13:puzzle.outcome==='draw'?1:5));
        result.append(mark,el('div','memo-result-title',puzzle.outcome==='win'?'VICTORY':puzzle.outcome==='draw'?'DRAW':'DEFEAT'),
          el('p','','あなた '+puzzle.playerPoints+' pt / '+opponent.name+' '+puzzle.npcPoints+' pt'));
        const rematch=action('もう一度対戦',()=>start(opponent,this.mode),'social-primary');rematch.dataset.puzzleRestart='';result.append(rematch);root.append(result);
      }
      const board=el('div','puzzle-board');
      board.tabIndex=-1;board.dataset.size=String(puzzle.size);board.dataset.mode=this.mode;
      if(this.mode==='random')board.dataset.difficulty=this.level.id;
      puzzle.tiles.forEach((value,i)=>{
        const owner=puzzle.owner(i),visible=puzzle.visible(i);
        const tile=action('',()=>{if(!reviewing&&puzzle.flip(i,'player'))draw();},'puzzle-tile'+(visible?' revealed':'')+(owner?' matched '+owner:'')+(visible&&value===0?' gold':''));
        tile.append(memoCardArt(visible?value:undefined));
        if(visible&&!previousVisible.has(i))tile.classList.add('memo-flip-new');
        if(owner){
          tile.append(el('span','memo-card-owner',owner==='player'?'✓':'●'));
          if(!previousMatched.has(i))tile.classList.add('memo-match-new');
        }
        if(!owner&&puzzle.firstCard===i)tile.classList.add('memo-first-card');
        if(reviewing&&visible&&!owner)tile.classList.add('memo-mismatch');
        tile.dataset.puzzleTile=String(i);if(owner)tile.dataset.owner=owner;
        tile.disabled=!!owner||reviewing||puzzle.turn!=='player'||puzzle.firstCard===i||puzzle.completed;
        tile.setAttribute('aria-label',visible?'カード '+(i+1)+'：'+memoCardName(value)+(owner?'（'+(owner==='player'?'あなた':'相手')+'が獲得）':''):'カード '+(i+1)+' をめくる');board.append(tile);
      });
      root.append(board);
      previousVisible=new Set(puzzle.tiles.map((_,i)=>i).filter(i=>puzzle.visible(i)));
      previousMatched=new Set(puzzle.tiles.map((_,i)=>i).filter(i=>puzzle.owner(i)));
      previousFinished=puzzle.completed;
      if(restoreBoardFocus&&!justFinished){
        const available = [...board.querySelectorAll<HTMLButtonElement>('button:enabled')];
        (available.find(tile => tile.dataset.puzzleTile === focusedTile) ?? available[0] ?? board).focus({preventScroll:true});
      }
      const lobby=action('対戦メニューへ',()=>{this.opponent=undefined;this.lobby='main';root.closest('.smartphone-body')?.scrollTo({top:0});draw();});lobby.dataset.matchLobby='';root.append(lobby);
      root.append(memoRecord(current,puzzle.size));
      if(scroller){
        scroller.scrollTop=justFinished?0:scrollTop;
        // On compact phones keep the NPC's newly exposed card in view.
        if(!puzzle.completed&&visibleTurn==='npc'&&!reviewing&&puzzle.firstCard!==undefined){
          const card=board.querySelector<HTMLElement>('[data-puzzle-tile="'+puzzle.firstCard+'"]');
          if(card){
            const rect=card.getBoundingClientRect(),area=scroller.getBoundingClientRect();
            if(rect.bottom>area.bottom)scroller.scrollTop+=rect.bottom-area.bottom+4;
            else if(rect.top<area.top)scroller.scrollTop-=area.top-rect.top+4;
          }
        }
      }
      schedule();
    };
    draw();return root;
  }
}
