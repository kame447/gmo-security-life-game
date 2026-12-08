import { registerGameAccount, latestAppCode } from './helpers/game-account';
import { describe, expect, it } from 'vitest';
import { PHONE_CONTENT } from '../src/phone/content';
import { PhoneModel } from '../src/phone/model';
import { GAME_MAIL_ADDRESS } from '../src/phone/account-auth';
import { deliverJuniorHighAccountInvite,JH_ACCOUNT_ID } from '../src/story/experience/jh-account';
import { HS_AOI_CONTACT, HS_AOI_THREAD } from '../src/data/hs-phone';
import { InstalledApps, PairPuzzle, OpponentPuzzle, RANDOM_PUZZLE_LEVELS, FRIEND_PUZZLE_SIZE, FRIEND_PUZZLE_TUNING, friendPuzzleTuning, FRIEND_ACCOUNTS, FEED, STORY_FEED, RANDOM_OPPONENTS, parseInstalledApps } from '../src/phone/installed-apps';

/** いいね・フォロー・投稿は PicDays のアカウントを作ってから。設定で作成して投稿一覧へ戻る。 */
const ACCOUNT = 'c'.repeat(64);
function createPicDaysAccount(phone: PhoneModel): void {
  phone.navigate('preferences');
  expect(registerGameAccount(phone, 'picdays', ACCOUNT)).toBe(true);
  phone.launch('picdays');
}

describe('installed phone apps', () => {
  it('persists completion or skip of the tutorial without adding a match', () => {
    const phone = new PhoneModel(PHONE_CONTENT,{initialOwned:true});
    expect(phone.markMemoLinkTutorialSeen()).toBe(false);
    phone.open();phone.launch('store');phone.installApp('class-puzzle');phone.launch('class-puzzle');
    expect(phone.markMemoLinkTutorialSeen()).toBe(false);
    expect(registerGameAccount(phone,'class-puzzle',ACCOUNT)).toBe(true);
    expect(phone.installedAppState.memoLinkTutorialSeen).toBeUndefined();
    expect(phone.markMemoLinkTutorialSeen()).toBe(true);
    const restored=new PhoneModel(PHONE_CONTENT,{initialOwned:false,saved:phone.save()});
    expect(restored.installedAppState.memoLinkTutorialSeen).toBe(true);
    expect(restored.installedAppState.puzzle.completed).toBe(0);
    expect(restored.installedAppState.matches).toBeUndefined();
    expect(parseInstalledApps({v:1,installed:['picdays'],memoLinkTutorialSeen:true})?.memoLinkTutorialSeen).toBeUndefined();
    expect(parseInstalledApps({v:1,installed:['class-puzzle'],memoLinkTutorialSeen:'true'})?.memoLinkTutorialSeen).toBeUndefined();
  });

  it('only persists the Haru match after a real friend-match result, not random matches', () => {
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true });
    phone.open(); phone.launch('store'); phone.installApp('class-puzzle'); phone.launch('class-puzzle');
    expect(registerGameAccount(phone, 'class-puzzle', ACCOUNT)).toBe(true);
    expect(phone.memoLinkProgress.playedWithHaru).toBe(false);
    expect(phone.recordPuzzle(12, 'win', { size: 24, points: 24 }, 'haru')).toBe(false);
    deliverJuniorHighAccountInvite({ stageId: 'junior-high', stepId: JH_ACCOUNT_ID }, phone, 1);
    expect(phone.recordPuzzle(12, 'win', { size: 24, points: 24 })).toBe(true);
    expect(phone.recordPuzzle(6, 'win', { size: 24, points: 24 }, 'haru')).toBe(false);
    expect(phone.memoLinkProgress.playedWithHaru).toBe(false);
    expect(phone.recordPuzzle(12, 'draw', { size: 24, points: 12 }, 'haru')).toBe(true);
    const restored = new PhoneModel(PHONE_CONTENT, { initialOwned: false, saved: phone.save() });
    expect(restored.memoLinkProgress.playedWithHaru).toBe(true);
  });

  it('requires the store and installation before launch; keeps existing home apps', () => {
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true });
    expect(phone.content.apps.map(a => a.id)).toEqual(['messages','mail','web','life','store','data','settings']);
    expect(phone.save().installedApps).toBeUndefined();
    phone.open();
    expect(phone.launch('picdays')).toBe(false);
    expect(phone.installApp('picdays')).toBe(false);
    expect(phone.launch('store')).toBe(true);
    expect(phone.installApp('picdays')).toBe(true);
    expect(phone.currentApp).toBeNull();
    expect(phone.takeInstalledApp()).toBe('picdays');
    expect(phone.takeInstalledApp()).toBeUndefined();
    phone.launch('store');
    expect(phone.installApp('picdays')).toBe(false);
    expect(phone.content.apps.some(a => a.id === 'picdays')).toBe(true);
    expect(phone.launch('picdays')).toBe(true);
  });
  it('saves likes, follows, posts and audience changes without affecting other apps', () => {
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: true });
    phone.open(); phone.launch('store'); phone.installApp('picdays'); phone.launch('picdays');
    createPicDaysAccount(phone);
    expect(phone.likeSocialPost('town-park')).toBe(true);
    expect(phone.followSocialAuthor('town-park')).toBe(true);
    expect(phone.publishSocialPost('park','friends')).toBe(true);
    const id = phone.installedAppState.posts[0].id;
    expect(phone.changeSocialAudience(id,'private')).toBe(true);
    expect(phone.publishSocialPost('real user data','public')).toBe(false);
    const restored = new PhoneModel(PHONE_CONTENT, { initialOwned: false, saved: phone.save() });
    expect(restored.installedAppState).toEqual(phone.installedAppState);
    expect(restored.isOpen).toBe(false);
    restored.open(); restored.launch('picdays');
    expect(restored.appNeedsLogin('picdays')).toBe(false);
    expect(restored.deleteSocialPost(id)).toBe(true);
    expect(restored.installedAppState.posts).toEqual([]);
    expect(restored.launch('web')).toBe(true);
  });
  it('repairs invalid local app data and preserves old save shape', () => {
    expect(parseInstalledApps({v:1,installed:['unknown','picdays','picdays'],likes:['town-park','invalid'],posts:[{id:1,topic:'park',audience:'friends'},{id:1,topic:'study',audience:'public'},{id:2,topic:'invalid',audience:'public'}]})).toEqual({
      v:1,installed:['picdays'],likes:['town-park'],following:[],posts:[{id:1,topic:'park',audience:'friends'}],puzzle:{completed:0,bestMoves:null}
    });
    expect(parseInstalledApps({v:2})).toBeUndefined();
  });
  it('saves only permissions confirmed from the Class Puzzle app', () => {
    const phone = new PhoneModel(PHONE_CONTENT,{initialOwned:true});
    phone.open(); phone.launch('store'); phone.installApp('class-puzzle');
    phone.launch('settings');
    expect(phone.setPuzzlePermissions('allow')).toBe(false);
    phone.launch('class-puzzle');
    expect(phone.setPuzzlePermissions('allow')).toBe(false);
    expect(phone.navigate('preferences')).toBe(false);
    expect(registerGameAccount(phone, 'class-puzzle', 'a'.repeat(64))).toBe(true);
    expect(phone.navigate('preferences')).toBe(true);
    expect(phone.puzzlePermissions).toBeUndefined();
    expect(phone.setPuzzlePermissions('deny')).toBe(true);
    const restored = new PhoneModel(PHONE_CONTENT,{initialOwned:false,saved:phone.save()});
    expect(restored.puzzlePermissions).toBe('deny');
    restored.restoreLegacyPuzzlePermissions('allow');
    expect(restored.puzzlePermissions).toBe('deny');
  });
  it('allows repeating matching rounds without scoring life progress', () => {
    const round = new PairPuzzle(() => 0.5);
    expect(round.tiles.length).toBe(12);
    for (let n=0;n<6;n++) {
      const pair = round.tiles.flatMap((value,i) => value === n ? [i] : []);
      expect(round.flip(pair[0])).toBe(true);
      expect(round.flip(pair[0])).toBe(false);
      expect(round.flip(pair[1])).toBe(true);
    }
    expect(round.completed).toBe(true);
    expect(round.moves).toBe(6);
    expect(round.flip(0)).toBe(false);
    const phone = new PhoneModel(PHONE_CONTENT,{initialOwned:true});
    phone.open(); phone.launch('store'); phone.installApp('class-puzzle'); phone.launch('class-puzzle');
    const token = 'a'.repeat(64);
    expect(phone.recordPuzzle(6)).toBe(false);
    expect(phone.navigate('preferences')).toBe(false);
    expect(registerGameAccount(phone, 'class-puzzle', 'raw-password')).toBe(false);
    expect(registerGameAccount(phone, 'class-puzzle', token)).toBe(true);
    expect(registerGameAccount(phone, 'class-puzzle', 'b'.repeat(64))).toBe(false);
    expect(phone.recordPuzzle(6)).toBe(true);
    expect(phone.recordPuzzle(9)).toBe(true);
    expect(phone.installedAppState.puzzle).toEqual({completed:2,bestMoves:6});
    expect(phone.recordPuzzle(1)).toBe(false);
    phone.home(); expect(phone.recordPuzzle(6)).toBe(false);
  });
});

describe('photo-first SNS and account settings', () => {
  it('has hundreds of distinct public feed posts and separate story accounts', () => {
    expect(FEED.length).toBeGreaterThanOrEqual(300);
    expect(new Set(FEED.map(p=>p.id)).size).toBe(FEED.length);
    expect(new Set(FEED.map(p=>p.caption)).size).toBe(FEED.length);
    expect(new Set(FEED.map(p=>p.topic)).size).toBe(12);
    expect(STORY_FEED.length).toBeGreaterThanOrEqual(10);
    expect(new Set(STORY_FEED.map(p=>p.author)).size).toBe(STORY_FEED.length);
  });
  it('publishes publicly by default; changes privacy in settings; keeps old posts and expires stories', () => {
    let now=100_000;
    const phone=new PhoneModel(PHONE_CONTENT,{initialOwned:true,epochClock:()=>now});
    phone.open();phone.launch('store');phone.installApp('picdays');phone.launch('picdays');
    createPicDaysAccount(phone);
    expect(phone.socialPrivacy).toEqual({privateAccount:false,posts:'public',stories:'public'});
    expect(phone.publishDefaultSocialPost('park')).toBe(true);
    expect(phone.publishSocialStory('sky')).toBe(true);
    expect(phone.installedAppState.posts[0].audience).toBe('public');
    expect(phone.socialStories[0].audience).toBe('public');
    expect(phone.setSocialPrivacy({privateAccount:true,posts:'friends',stories:'private'})).toBe(false);
    phone.launch('settings');
    expect(phone.setSocialPrivacy({privateAccount:true,posts:'friends',stories:'private'})).toBe(false);
    phone.launch('picdays');phone.navigate('preferences');
    expect(phone.setSocialPrivacy({privateAccount:true,posts:'friends',stories:'private'})).toBe(true);
    expect(phone.socialAudience('public')).toBe('friends');
    phone.launch('picdays');phone.publishDefaultSocialPost('food');phone.publishSocialStory('cafe');
    expect(phone.installedAppState.posts.map(p=>p.audience)).toEqual(['friends','public']);
    expect(phone.socialStories.map(p=>p.audience)).toEqual(['private','public']);
    const restored=new PhoneModel(PHONE_CONTENT,{initialOwned:false,saved:phone.save(),epochClock:()=>now});
    expect(restored.socialPrivacy).toEqual(phone.socialPrivacy);
    expect(restored.socialStories).toEqual(phone.socialStories);
    now+=86_400_000;expect(restored.socialStories).toEqual([]);
  });
  it('tracks fictional accounts independently, supports reuse and requires the current token to change', () => {
    const phone=new PhoneModel(PHONE_CONTENT,{initialOwned:true});
    phone.open();phone.launch('store');phone.installApp('picdays');phone.launch('store');phone.installApp('class-puzzle');
    const a='a'.repeat(64),b='b'.repeat(64);
    phone.launch('settings');
    expect(registerGameAccount(phone, 'class-puzzle', a)).toBe(false);
    expect(phone.setAppPassword('picdays',a)).toBe(false);
    phone.launch('picdays');phone.navigate('preferences');
    expect(registerGameAccount(phone, 'picdays', a)).toBe(true);
    expect(phone.setAppPassword('class-puzzle',a)).toBe(false);
    expect(phone.setAppPassword('picdays',b)).toBe(false);
    expect(phone.setAppPassword('picdays',b,a)).toBe(true);
    phone.launch('class-puzzle');
    expect(registerGameAccount(phone, 'class-puzzle', a)).toBe(true);
    phone.navigate('preferences');
    expect(phone.setAppPassword('class-puzzle',b)).toBe(false);
    expect(phone.setAppPassword('class-puzzle',b,a)).toBe(true);
    expect(phone.setAppPassword('class-puzzle',a,b)).toBe(true);
    expect(phone.installedAppState.accounts).toEqual({
      picdays:{token:b,email:GAME_MAIL_ADDRESS,twoStep:true,signedIn:true},
      'class-puzzle':{token:a,email:GAME_MAIL_ADDRESS,twoStep:true,signedIn:true}
    });
    const restored=new PhoneModel(PHONE_CONTENT,{initialOwned:false,saved:phone.save()});
    restored.open();restored.launch('picdays');
    expect(restored.appNeedsLogin('picdays')).toBe(false);
    expect(restored.publishDefaultSocialPost('park')).toBe(true);
    restored.navigate('preferences');
    expect(restored.signOutApp('picdays')).toBe(true);
    expect(restored.appNeedsLogin('picdays')).toBe(true);
    expect(restored.publishDefaultSocialPost('park')).toBe(false);
    expect(restored.signInApp('picdays',a,GAME_MAIL_ADDRESS)).toBe('invalid');
    expect(restored.signInApp('picdays',b,'other@life-mail.example')).toBe('invalid');
    expect(restored.signInApp('picdays',b,GAME_MAIL_ADDRESS)).toBe('code-sent');
    expect(restored.verifyAppLoginCode('picdays',latestAppCode(restored,'picdays','ログイン認証コード'))).toBe('verified');
    restored.launch('picdays');
    expect(restored.publishDefaultSocialPost('park')).toBe(true);
    restored.launch('class-puzzle');
    expect(restored.appHasAccount('class-puzzle')).toBe(true);
    expect(registerGameAccount(restored, 'class-puzzle', b)).toBe(false);
    expect(restored.appNeedsLogin('class-puzzle')).toBe(false);
    expect(restored.recordPuzzle(6)).toBe(true);
    restored.navigate('preferences');
    expect(restored.signOutApp('class-puzzle')).toBe(true);
    const loggedOut = new PhoneModel(PHONE_CONTENT,{initialOwned:false,saved:restored.save()});
    loggedOut.open(); loggedOut.launch('class-puzzle');
    expect(loggedOut.appNeedsLogin('class-puzzle')).toBe(true);
    expect(loggedOut.recordPuzzle(6)).toBe(false);
    expect(loggedOut.signInApp('class-puzzle',a,GAME_MAIL_ADDRESS)).toBe('code-sent');
    expect(loggedOut.verifyAppLoginCode('class-puzzle',latestAppCode(loggedOut,'class-puzzle','ログイン認証コード'))).toBe('verified');
    expect(loggedOut.recordPuzzle(6)).toBe(true);
  });
  it('keeps guest-era records when the old save sets up Class Puzzle', () => {
    const phone = new PhoneModel(PHONE_CONTENT, { initialOwned: false, saved: { v: 1, owned: true, installedApps: {
      v: 1, installed: ['class-puzzle'], puzzle: { completed: 2, bestMoves: 7 }, matches: { win: 1, lose: 0, draw: 1 },
    } } });
    phone.open(); phone.launch('class-puzzle');
    expect(phone.recordPuzzle(6)).toBe(false);
    expect(registerGameAccount(phone, 'class-puzzle', 'a'.repeat(64))).toBe(true);
    expect(phone.installedAppState.puzzle).toEqual({ completed: 2, bestMoves: 7 });
    expect(phone.installedAppState.matches).toEqual({ win: 1, lose: 0, draw: 1 });
  });
});
describe('NPC memory duel', () => {
  it('alternates on a mismatch and never accepts a player move during an NPC turn', () => {
    const match=new OpponentPuzzle(()=>0.37);
    const second=match.tiles.findIndex(v=>v!==match.tiles[0]);
    expect(match.flip(0,'player')).toBe(true);
    expect(match.flip(second,'player')).toBe(true);
    expect(match.turn).toBe('npc');
    expect(match.flip(1,'player')).toBe(false);
    expect(match.hasMismatch).toBe(true);
    expect(match.visible(0)).toBe(true);
    expect(match.visible(second)).toBe(true);
    match.hideMismatch();
    expect(match.hasMismatch).toBe(false);
    expect(match.visible(0)).toBe(false);
    expect(match.visible(second)).toBe(false);
    expect(match.turn).toBe('npc');
    const chosen=match.chooseNpcCard();
    expect(chosen).not.toBeUndefined();
    expect(match.flip(chosen!,'npc')).toBe(true);
    expect(match.flip(chosen!,'npc')).toBe(false);
  });
  it('preserves old saves and stores records separately by board size', () => {
    const apps=new InstalledApps();
    apps.install('class-puzzle');
    expect(apps.completePuzzle(7,'win')).toBe(true);
    expect(apps.completePuzzle(10,'win',{size:12,points:17})).toBe(true);
    expect(apps.completePuzzle(12,'win',{size:16,points:21})).toBe(true);
    expect(apps.completePuzzle(12,'lose',{size:24,points:7})).toBe(true);
    expect(apps.completePuzzle(6,'win',{size:24,points:100})).toBe(false);
    expect(apps.completePuzzle(40,'win',{size:48,points:40})).toBe(true);
    const restored=new InstalledApps(apps.save()).snapshot();
    expect(restored.puzzle.bestMoves).toBe(7);
    expect(restored.matches).toEqual({win:4,lose:1,draw:0});
    expect(restored.memoLink).toEqual({streak:1,bestStreak:2,bestPoints:{12:17,16:21,24:7,48:40}});
  });
  it('scores gold, combos and a successful charge, consuming the charge only once', () => {
    const match=new OpponentPuzzle(()=>0.37);
    const gold=match.tiles.map((v,i)=>v===0?i:-1).filter(i=>i>=0);
    expect(match.charge('npc')).toBe(false);
    expect(match.charge('player')).toBe(true);
    expect(match.charge('player')).toBe(false);
    for(const i of gold)expect(match.flip(i,'player')).toBe(true);
    expect(match.playerPoints).toBe(6);
    expect(match.chargeActor).toBeUndefined();
    expect(match.chargeAvailable('player')).toBe(false);
    for(const i of match.tiles.map((v,i)=>v===1?i:-1).filter(i=>i>=0))match.flip(i,'player');
    expect(match.playerPoints).toBe(9);
    expect(match.combo('player')).toBe(2);
    expect(match.playerScore).toBe(2);
  });
  it('awards the opponent points on a failed charge and blocks a charge during review', () => {
    const match=new OpponentPuzzle(()=>0.37);
    match.charge('player');
    match.flip(0,'player');
    match.flip(match.tiles.findIndex(v=>v!==match.tiles[0]),'player');
    expect(match.npcPoints).toBe(2);
    expect(match.playerPoints).toBe(0);
    expect(match.canCharge('npc')).toBe(false);
    match.hideMismatch();
    expect(match.canCharge('npc')).toBe(true);
  });
  it('can misremember a previously seen match even when the matching card is known', () => {
    let queue:number[]=[];
    const match=new OpponentPuzzle(()=>queue.shift()??0.37,16,24,{recall:0.48,charge:0.2});
    const first=0, other=match.tiles.findIndex(v=>v!==match.tiles[first]);
    const mate=match.tiles.findIndex((v,i)=>i!==first&&v===match.tiles[first]);
    match.flip(first,'player');match.flip(other,'player');match.hideMismatch();
    match.flip(mate,'npc');
    queue=[0.1,0.1];
    expect(match.chooseNpcCard()).toBe(first);
    const available=match.tiles.map((_,i)=>i).filter(i=>i!==mate);
    queue=[0.99,(available.indexOf(other)+0.5)/available.length];
    expect(match.chooseNpcCard()).toBe(other);
    expect(match.flip(other,'npc')).toBe(true);
    expect(match.hasMismatch).toBe(true);
    expect(match.turn).toBe('player');
  });
  it('expert always uses a known matching card even at a high random roll', () => {
    let queue:number[]=[];
    const expert=RANDOM_PUZZLE_LEVELS.at(-1)!;
    const match=new OpponentPuzzle(()=>queue.shift()??0.37,expert.memory,expert.size,expert);
    const first=0, other=match.tiles.findIndex(v=>v!==match.tiles[first]);
    const mate=match.tiles.findIndex((v,i)=>i!==first&&v===match.tiles[first]);
    match.flip(first,'player');match.flip(other,'player');match.hideMismatch();
    match.flip(mate,'npc');
    queue=[0.999999,0.999999];
    expect(match.chooseNpcCard()).toBe(first);
  });
  it('sets distinct memory, recall and board sizes for random difficulty and weaker friends', () => {
    expect(RANDOM_PUZZLE_LEVELS.map(level=>level.size)).toEqual([24,30,36,48]);
    for(let i=1;i<RANDOM_PUZZLE_LEVELS.length;i++){
      const low=RANDOM_PUZZLE_LEVELS[i-1],high=RANDOM_PUZZLE_LEVELS[i];
      expect(high.memory).toBeGreaterThan(low.memory);
      expect(high.recall).toBeGreaterThan(low.recall);
      expect(high.charge).toBeGreaterThan(low.charge);
    }
    expect(RANDOM_PUZZLE_LEVELS.at(-1)!.recall).toBe(1);
    expect(RANDOM_PUZZLE_LEVELS.slice(0,-1).every(level=>level.recall<1)).toBe(true);
    expect(FRIEND_PUZZLE_SIZE).toBe(24);
    expect(FRIEND_PUZZLE_TUNING.recall).toBeLessThan(RANDOM_PUZZLE_LEVELS[0].recall);
    const aoi=FRIEND_ACCOUNTS.find(friend=>friend.id==='aoi')!,haru=FRIEND_ACCOUNTS.find(friend=>friend.id==='haru')!;
    // アオイは従来どおり、共通の友達設定のまま。
    expect(aoi.puzzleMemory).toBe(3);
    expect(friendPuzzleTuning(aoi)).toEqual({recall:0.36,charge:0.12});
    // ハルは従来の友達より強く、初級より上で、中級には届かない。
    const tuning=friendPuzzleTuning(haru),easy=RANDOM_PUZZLE_LEVELS[0],normal=RANDOM_PUZZLE_LEVELS[1];
    expect(haru.puzzleMemory).toBeGreaterThan(4);
    expect(haru.puzzleMemory).toBeLessThan(normal.memory);
    expect(tuning.recall).toBeGreaterThan(easy.recall);
    expect(tuning.recall).toBeLessThan(normal.recall);
    expect(tuning.charge).toBeGreaterThan(easy.charge);
    expect(tuning.charge).toBeLessThan(normal.charge);
    expect(tuning).toBe(haru.puzzleTuning);
  });
  it('makes Haru somewhat tougher than before and still weaker than the normal random level', () => {
    // 固定 seed の多数対局。相手役は、直近6枚を覚え、6割で覚えているペアを取る基準の人（チャージは使わない）。
    const rate=(memory:number,tuning:{recall:number;charge:number})=>{
      const games=1500;let npcWins=0;
      for(let seed=1;seed<=games;seed++){
        let state=seed;const rng=()=>((state=(state*1664525+1013904223)>>>0)/2**32);
        const match=new OpponentPuzzle(rng,memory,FRIEND_PUZZLE_SIZE,tuning);
        const seen=new Map<number,number>();
        const pick=(cards:number[])=>cards[Math.floor(rng()*cards.length)];
        let flips=0;
        while(!match.completed&&flips++<5000){
          if(match.hasMismatch)match.hideMismatch();
          if(match.turn==='npc'){
            if(match.shouldNpcCharge())match.charge('npc');
            match.flip(match.chooseNpcCard()!,'npc');
            continue;
          }
          const available=match.tiles.map((_,i)=>i).filter(i=>!match.owner(i)&&match.firstCard!==i);
          const fresh=available.filter(i=>!seen.has(i)),guess=fresh.length?fresh:available;
          let card=pick(available);
          if(rng()<0.6){
            if(match.firstCard!==undefined){
              const hit=available.filter(i=>seen.get(i)===match.tiles[match.firstCard!]);
              card=hit.length?pick(hit):pick(guess);
            }else{
              const known=available.filter(i=>seen.has(i)&&available.some(j=>j!==i&&seen.get(j)===seen.get(i)));
              card=known.length?pick(known):pick(guess);
            }
          }
          seen.delete(card);seen.set(card,match.tiles[card]);
          if(seen.size>6)seen.delete(seen.keys().next().value!);
          match.flip(card,'player');
          for(const key of [...seen.keys()])if(match.owner(key))seen.delete(key);
        }
        if(match.outcome==='lose')npcWins++;
      }
      return npcWins/games;
    };
    const haru=FRIEND_ACCOUNTS.find(friend=>friend.id==='haru')!;
    const before=rate(4,FRIEND_PUZZLE_TUNING),now=rate(haru.puzzleMemory,friendPuzzleTuning(haru));
    const easy=rate(RANDOM_PUZZLE_LEVELS[0].memory,RANDOM_PUZZLE_LEVELS[0]);
    const normal=rate(RANDOM_PUZZLE_LEVELS[1].memory,{...RANDOM_PUZZLE_LEVELS[1]});
    expect(now).toBeGreaterThan(before+0.15);
    expect(now).toBeGreaterThan(easy);
    expect(now).toBeLessThan(normal-0.15);
  });
  it('all four random levels and both friend profiles finish seeded matches without invalid moves', () => {
    const profiles=[...RANDOM_PUZZLE_LEVELS,...FRIEND_ACCOUNTS.map(friend=>({size:FRIEND_PUZZLE_SIZE,memory:friend.puzzleMemory,...friendPuzzleTuning(friend)}))];
    for(const profile of profiles)for(let seed=1;seed<=10;seed++){
      let state=seed;const rng=()=>((state=(state*1664525+1013904223)>>>0)/2**32);
      const match=new OpponentPuzzle(rng,profile.memory,profile.size,profile);
      expect(match.tiles.length).toBe(profile.size);
      expect(new Set(match.tiles).size).toBe(profile.size/2);
      let flips=0;
      while(!match.completed&&flips++<10000){
        if(match.hasMismatch)match.hideMismatch();
        if(match.shouldNpcCharge())expect(match.charge('npc')).toBe(true);
        const side=match.turn,available=match.tiles.map((_,i)=>i).filter(i=>!match.owner(i)&&match.firstCard!==i);
        const index=side==='npc'?match.chooseNpcCard()!:available[Math.floor(rng()*available.length)];
        expect(match.flip(index,side)).toBe(true);
      }
      expect(match.completed).toBe(true);
      expect(match.playerScore+match.npcScore).toBe(profile.size/2);
    }
  });
  it('uses only known cards for an NPC charge and finishes all board sizes', () => {
    for(const size of [12,16,24] as const){
      let state=7;const rng=()=>((state=(state*1664525+1013904223)>>>0)/2**32);
      const match=new OpponentPuzzle(rng,8,size);
      expect(match.tiles.length).toBe(size);
      expect(match.shouldNpcCharge()).toBe(false);
      let flips=0;
      while(!match.completed&&flips++<2000){
        if(match.hasMismatch)match.hideMismatch();
        const side=match.turn;
        if(match.shouldNpcCharge())expect(match.charge('npc')).toBe(true);
        const available=match.tiles.map((_,i)=>i).filter(i=>!match.owner(i)&&match.firstCard!==i);
        const i=side==='npc'?match.chooseNpcCard()!:available[Math.floor(rng()*available.length)];
        expect(match.flip(i,side)).toBe(true);
      }
      expect(match.completed).toBe(true);
      expect(match.playerScore+match.npcScore).toBe(size/2);
      expect(match.playerPoints+match.npcPoints).toBeGreaterThanOrEqual(size+1);
    }
  });
  it('plays many seeded matches to a result, with six pairs distributed exactly once', () => {
    for(let seed=1;seed<=20;seed++){
      let state=seed;const rng=()=>((state=(state*1664525+1013904223)>>>0)/2**32);
      const match=new OpponentPuzzle(rng);
      let flips=0;
      while(!match.completed&&flips++<500){
        const side=match.turn,available=match.tiles.map((_,i)=>i).filter(i=>!match.owner(i)&&match.firstCard!==i);
        const i=side==='npc'?match.chooseNpcCard()!:available[Math.floor(rng()*available.length)];
        expect(match.flip(i,side)).toBe(true);
      }
      expect(match.completed).toBe(true);
      expect(match.playerScore+match.npcScore).toBe(6);
      expect(match.outcome).toBe(match.playerPoints===match.npcPoints?'draw':match.playerPoints>match.npcPoints?'win':'lose');
    }
  });
});

describe('friend accounts and match routes',()=>{
  it('does not invent friends before the actual contacts and shows Haru after the invitation',()=>{
    const phone=new PhoneModel(PHONE_CONTENT,{initialOwned:true});
    expect(phone.friendAccounts).toEqual([]);
    expect(phone.socialFeed.some(p=>p.authorId)).toBe(false);
    expect(RANDOM_OPPONENTS.every(p=>String(p.name)!=='ハル')).toBe(true);
    deliverJuniorHighAccountInvite({stageId:'junior-high',stepId:JH_ACCOUNT_ID},phone,1000);
    expect(phone.friendAccounts.map(p=>p.name)).toEqual(['ハル']);
    expect(phone.socialFeed.filter(p=>p.authorId==='haru')).toHaveLength(3);
    expect(phone.socialStoryFeed.some(p=>p.authorId==='haru')).toBe(true);
    phone.open();phone.launch('store');phone.installApp('picdays');phone.launch('picdays');
    createPicDaysAccount(phone);
    expect(phone.followSocialAuthor('haru-park')).toBe(true);
    expect(phone.followSocialAuthor('aoi-books')).toBe(false);
    phone.ensureChatThread(HS_AOI_THREAD,HS_AOI_CONTACT);
    expect(phone.friendAccounts.map(p=>p.name)).toEqual(['ハル','アオイ']);
    expect(phone.followSocialAuthor('aoi-books')).toBe(true);
    const restored=new PhoneModel(PHONE_CONTENT,{initialOwned:false,saved:phone.save()});
    expect(restored.friendAccounts.map(p=>p.name)).toEqual(['ハル','アオイ']);
    expect(restored.installedAppState.following).toEqual(['haru-park','aoi-books']);
  });
});
