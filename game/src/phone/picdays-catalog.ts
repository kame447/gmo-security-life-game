import type { FeedPost, TopicId } from './installed-apps';

/** Fictional public accounts; no real celebrity names, photos or external services. */
export const PUBLIC_ACCOUNTS = [
  { name:'水瀬ユイ', kind:'アーティスト', icon:'music', color:'#795a9a' },
  { name:'瀬川レン', kind:'サッカー選手', icon:'sport', color:'#317d7c' },
  { name:'星野ナナ', kind:'俳優', icon:'person', color:'#bf7288' },
  { name:'つむぎキッチン', kind:'料理クリエイター', icon:'food', color:'#db9a59' },
  { name:'旅するアトリエ', kind:'写真家', icon:'camera', color:'#6887a0' },
  { name:'青葉ニュース', kind:'ニュース・公式', icon:'news', color:'#375d88' },
  { name:'みなと鉄道 公式', kind:'交通・公式', icon:'train', color:'#5b8d68' },
  { name:'月灯り書店 公式', kind:'書店・公式', icon:'book', color:'#9c754d' },
] as const;

export function publicAccount(author: string) {
  return PUBLIC_ACCOUNTS.find(account=>account.name===author);
}

export type PicdaysScene =
  | 'park-bench'|'park-play'|'park-path'|'garden'|'flower-close'|'bouquet'
  | 'street'|'storefront'|'night-street'|'notebook'|'desk'|'book-close'|'bookshelf'
  | 'bento'|'pasta'|'cooking'|'coffee'|'cake'|'cafe-window'
  | 'clouds'|'sunset'|'blue-sky'|'train-platform'|'train-window'|'train-exterior'
  | 'football'|'running'|'gym'|'dog'|'cat'|'pet-toy'|'beach'|'sea-sunset'|'shells'
  | 'concert'|'recording'|'film'|'portrait'|'news'
  | 'park-picnic'|'park-shade'|'park-friends'|'street-alley'|'street-market'|'shopping-arcade'
  | 'study-class'|'study-break'|'food-set'|'food-kitchen'|'food-pot'
  | 'iced-drink'|'cafe-reading'|'sky-rays'|'sky-dawn'|'train-interior'|'train-station'
  | 'sports-team'|'sports-break'|'pet-walk'|'pet-sleep'|'pet-meal'|'book-library'|'book-mark'|'book-night'
  | 'sea-waves'|'flower-buds'|'flower-field';

const row=(id:string,author:string,topic:TopicId,caption:string,likes:number,seed:number,time:string):FeedPost=>
  ({id,author,avatar:author[0],topic,caption,likes,seed,time});

export const FEATURED_POSTS: readonly FeedPost[] = [
  row('featured-yui-live','水瀬ユイ','town','昨日のライブで歌っているところを撮ってもらいました。みんなありがとう！',18324,1001,'20分前'),
  row('featured-ren-match','瀬川レン','sports','試合終了！最後まで応援ありがとう。次の試合も頑張ります。',9462,1002,'45分前'),
  row('featured-nana-film','星野ナナ','town','新作映画の撮影が終わりました。公開まであと少し。',12680,1003,'1時間前'),
  row('featured-kitchen-pasta','つむぎキッチン','food','トマトとバジルのパスタ。今日は簡単なレシピを作りました。',3812,1004,'2時間前'),
  row('featured-atelier-coast','旅するアトリエ','sea','旅先で出会った海辺の夕焼け。波音まで残しておきたい。',2187,1005,'2時間前'),
  row('featured-news-square','青葉ニュース','town','駅前広場の新しい花壇が完成しました。週末は周辺でイベントが開かれます。',624,1006,'3時間前'),
  row('featured-rail-line','みなと鉄道 公式','train','本日、新しい車両が営業運転を開始しました。ホームから撮影した一枚です。',1758,1007,'3時間前'),
  row('featured-books-display','月灯り書店 公式','books','新刊の特集棚を作りました。お気に入りの一冊を探しに来てください。',287,1008,'4時間前'),
  row('featured-yui-record','水瀬ユイ','study','レコーディングスタジオから。新しい曲を制作中です。',11430,1009,'6時間前'),
  row('featured-ren-training','瀬川レン','sports','朝のトレーニング。ランニングシューズも新しくしました。',6711,1010,'8時間前'),
  row('featured-nana-portrait','星野ナナ','cafe','撮影の合間に撮ってもらったポートレート。今日の衣装です。',10628,1011,'昨日'),
  row('featured-kitchen-cake','つむぎキッチン','cafe','いちごのショートケーキが焼けました。週末のおやつにどうぞ。',2784,1012,'昨日'),
];

/** Keep every old post ID and its author intact; insert recommendations into the feed. */
export function insertFeaturedPosts(posts:readonly FeedPost[]): FeedPost[] {
  const result:FeedPost[]=[];
  let featured=0;
  for(let i=0;i<posts.length;i++){
    result.push(posts[i]);
    if(featured<FEATURED_POSTS.length && (i===0 || i%3===2)) result.push(FEATURED_POSTS[featured++]);
  }
  return [...result,...FEATURED_POSTS.slice(featured)];
}

/** Mix friends into the timeline rather than showing a block of all six historical friend posts. */
export function mixFriendPosts(publicPosts:readonly FeedPost[], friends:readonly FeedPost[]): FeedPost[] {
  const result:FeedPost[]=[];
  let friend=0;
  for(let i=0;i<publicPosts.length;i++){
    result.push(publicPosts[i]);
    if(i%3===1 && friend<friends.length)result.push(friends[friend++]);
  }
  return [...result,...friends.slice(friend)];
}

const variants:Record<TopicId,readonly PicdaysScene[]> = {
  park:['park-path','park-bench','park-play'], town:['street','storefront','night-street'],
  study:['notebook','desk'], food:['bento','pasta','cooking'], cafe:['coffee','cake','cafe-window'],
  sky:['clouds','sunset','blue-sky'], train:['train-platform','train-window','train-exterior'],
  sports:['football','running','gym'], pet:['dog','cat','pet-toy'],
  books:['book-close','bookshelf'], sea:['beach','sea-sunset','shells'], flowers:['garden','flower-close','bouquet'],
};

/** The caption selects the subject, not merely a different color of the same illustration. */
export function picdaysScene(topic:TopicId, seed:number, caption=''):PicdaysScene {
  if(/レコーディング/.test(caption))return 'recording';
  if(/ライブ|ステージ/.test(caption))return 'concert';
  if(/映画/.test(caption))return 'film';
  if(/ポートレート|衣装/.test(caption))return 'portrait';
  if(/駅前広場/.test(caption))return 'news';
  switch(topic){
    case 'park':
      if(/花壇/.test(caption))return 'garden';
      if(/お昼/.test(caption))return 'park-picnic';
      if(/木陰/.test(caption))return 'park-shade';
      if(/ベンチ|ひと休み/.test(caption))return 'park-bench';
      if(/ブランコ/.test(caption))return 'park-play';
      if(/遊ん|友達/.test(caption))return 'park-friends';
      return 'park-path';
    case 'town':
      if(/休日の街|賑やか|にぎやか/.test(caption))return 'street-market';
      if(/遠回り|向こうまで/.test(caption))return 'street-alley';
      if(/商店街/.test(caption))return 'shopping-arcade';
      if(/店|看板/.test(caption))return 'storefront';
      return /夕方|夜/.test(caption)?'night-street':'street';
    case 'study':
      if(/明日の準備/.test(caption))return 'study-class';
      if(/合間|ひと休み/.test(caption))return 'study-break';
      return /机|集中/.test(caption)?'desk':'notebook';
    case 'food':
      if(/弁当/.test(caption))return 'bento';
      if(/パスタ/.test(caption))return 'pasta';
      if(/初めて作/.test(caption))return 'food-kitchen';
      if(/あたたかい/.test(caption))return 'food-pot';
      if(/家で|お腹/.test(caption))return 'food-set';
      return /盛り付け|作/.test(caption)?'cooking':variants.food[seed%3];
    case 'cafe':
      if(/ケーキ|おやつ/.test(caption))return 'cake';
      if(/読書/.test(caption))return 'cafe-reading';
      if(/飲み物/.test(caption))return 'iced-drink';
      return /窓|お店/.test(caption)?'cafe-window':'coffee';
    case 'sky':
      if(/雲の間/.test(caption))return 'sky-rays';
      if(/夕焼け|夕方/.test(caption))return 'sunset';
      if(/雲/.test(caption))return 'clouds';
      return /朝/.test(caption)?'sky-dawn':'blue-sky';
    case 'train':
      if(/車窓|窓から/.test(caption))return 'train-window';
      if(/一息/.test(caption))return 'train-interior';
      if(/違う駅|次は/.test(caption))return 'train-station';
      return /ホーム|車両|乗り換え/.test(caption)?'train-platform':'train-exterior';
    case 'sports':
      if(/試合|サッカー/.test(caption))return 'football';
      if(/みんな/.test(caption))return 'sports-team';
      if(/水/.test(caption))return 'sports-break';
      return /走|ランニング|シューズ/.test(caption)?'running':/練習|運動/.test(caption)?'gym':variants.sports[seed%3];
    case 'pet':
      if(/眠って/.test(caption))return 'pet-sleep';
      if(/散歩/.test(caption))return 'pet-walk';
      if(/食べ/.test(caption))return 'pet-meal';
      return /おもちゃ|遊/.test(caption)?'pet-toy':variants.pet[seed%3];
    case 'books':
      if(/図書館|本と一緒/.test(caption))return 'book-library';
      if(/しおり/.test(caption))return 'book-mark';
      if(/夜まで/.test(caption))return 'book-night';
      return /本屋|棚/.test(caption)?'bookshelf':'book-close';
    case 'sea':
      if(/夕焼け|夕方/.test(caption))return 'sea-sunset';
      if(/貝殻/.test(caption))return 'shells';
      return /波/.test(caption)?'sea-waves':'beach';
    case 'flowers':
      if(/つぼみ/.test(caption))return 'flower-buds';
      if(/花壇/.test(caption))return 'garden';
      if(/道ばた|小さな花|花びら/.test(caption))return 'flower-close';
      return /季節|色/.test(caption)?'flower-field':variants.flowers[seed%3];
  }
}

export function accountIdentity(author:string,authorId?:string):string {
  return authorId??author;
}
export function identityHash(key:string):number {
  let hash=2166136261;
  for(const char of key)hash=Math.imul(hash^char.charCodeAt(0),16777619);
  return hash>>>0;
}
