import { describe, expect, it } from 'vitest';
import { FEED, FRIEND_POSTS, STORY_FEED, parseInstalledApps } from '../src/phone/installed-apps';
import { FEATURED_POSTS, PUBLIC_ACCOUNTS, mixFriendPosts, picdaysScene, publicAccount, identityHash } from '../src/phone/picdays-catalog';
import { accountAvatarSvg, picdaysPhotoSvg } from '../src/ui/picdays-art';
import { drawNpc } from '../src/render/npc-sprite';
import type { C2D } from '../src/render/draw';

describe('PicDays visual identity and feed',()=>{
  it('preserves the original feed IDs and mixes fictional public figures without making them friends',()=>{
    expect(FEED).toHaveLength(375);
    expect(new Set(FEED.map(post=>post.id)).size).toBe(375);
    expect(FEED[0].id).toBe('town-park');
    expect(FEED[1].id).toBe('featured-yui-live');
    expect(FEED.filter(post=>publicAccount(post.author))).toHaveLength(12);
    expect(PUBLIC_ACCOUNTS).toHaveLength(8);
    expect(FEED.every(post=>post.authorId===undefined)).toBe(true);
    for(let i=1;i<=360;i++)expect(FEED.some(post=>post.id==='feed-'+i)).toBe(true);
    expect(STORY_FEED).toHaveLength(18);
    expect(STORY_FEED.some(post=>publicAccount(post.author))).toBe(true);
    const saved=parseInstalledApps({v:1,installed:['picdays'],likes:['feed-1','featured-yui-live'],following:['town-park','featured-ren-match']});
    expect(saved?.likes).toEqual(['feed-1','featured-yui-live']);
    expect(saved?.following).toEqual(['town-park','featured-ren-match']);
  });
  it('interleaves friend posts without losing or duplicating a post',()=>{
    const mixed=mixFriendPosts(FEED,FRIEND_POSTS);
    expect(mixed).toHaveLength(381);
    expect(new Set(mixed.map(post=>post.id)).size).toBe(381);
    expect(mixed.slice(0,12).some(post=>post.authorId==='haru')).toBe(true);
    expect(mixed.slice(0,12).some(post=>publicAccount(post.author))).toBe(true);
    expect(mixFriendPosts(FEED,[])).toEqual(FEED);
  });
  it('uses the same portrait for all posts by the same account',()=>{
    for(const key of ['haru','aoi']){
      const posts=FRIEND_POSTS.filter(post=>post.authorId===key);
      expect(new Set(posts.map(post=>accountAvatarSvg(post.author,post.authorId))).size).toBe(1);
    }
    expect(accountAvatarSvg('ハル','haru')).not.toBe(accountAvatarSvg('アオイ','aoi'));
    expect(new Set(PUBLIC_ACCOUNTS.map(a=>accountAvatarSvg(a.name))).size).toBe(8);
  });
  it('draws Haru and Aoi from their in-game NPC head, at twice the detail, across photos and avatars',()=>{
    for(const [key,name,npc] of [['haru','ハル','friend'],['aoi','アオイ','classmate']] as const){
      // ゲームの頭（13 行）で使っている色。写真の顔は、これに瞳の色と口の中の明るい赤を足しただけの色で描く。
      const colors=new Set<string>(['#5a3b2e','#ef8d84']);
      const ctx={fillStyle:'',fillRect(_x:number,y:number,_w:number,h:number){if(y<13||y+h<=13)colors.add(this.fillStyle);}};
      drawNpc(ctx as unknown as C2D,npc,'down',0);
      const face=(svg:string)=>{
        const match=svg.match(new RegExp('<g data-illustrated-face="'+identityHash(key)+'">([\\s\\S]*?)</g>'));
        expect(match).not.toBeNull();
        const rects=[...match![1].matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" fill="([^"]+)"\/>/g)];
        return { rects, fills:new Set(rects.map(r=>r[5])) };
      };
      const check=(svg:string)=>{
        const { rects, fills }=face(svg);
        for(const fill of fills)expect(colors,fill).toContain(fill);
        // 2 倍の細かさ（半ドットの位置・高さ）で、目の光（白）と瞳が入っている。
        expect(rects.every(r=>r[4]==='0.5')).toBe(true);
        expect(rects.some(r=>Number(r[1])%1!==0)).toBe(true);
        expect(fills).toContain('#5a3b2e');
      };
      const avatar=accountAvatarSvg(name,key);
      expect(avatar).toContain('data-game-sprite="'+npc+'"');
      check(avatar);
      const posts=FRIEND_POSTS.filter(p=>p.authorId===key);
      let photos=0;
      for(const post of posts){
        const svg=picdaysPhotoSvg(post.topic,post.seed,post.caption,post.author,post.authorId);
        if(svg.includes('data-illustrated-face="'+identityHash(key)+'"')){
          check(svg);
          photos++;
        }
      }
      expect(photos).toBeGreaterThan(0);
    }
  });

  it('maps caption subjects to different compositions and renders every feed item',()=>{
    expect(picdaysScene('park',1,'ベンチで休憩')).toBe('park-bench');
    expect(picdaysScene('park',1,'ブランコで遊んだ')).toBe('park-play');
    expect(picdaysScene('cafe',1,'ケーキを食べた')).toBe('cake');
    expect(picdaysScene('train',1,'窓から見える景色')).toBe('train-window');
    expect(picdaysScene('town',1,'ライブ会場')).toBe('concert');
    expect(picdaysPhotoSvg('park',1,'ベンチ')).not.toBe(picdaysPhotoSvg('park',1,'ブランコ'));
    expect(new Set(FEATURED_POSTS.map(post=>picdaysScene(post.topic,post.seed,post.caption))).size).toBeGreaterThanOrEqual(10);
    for(const post of [...FEED,...FRIEND_POSTS]){
      const svg=picdaysPhotoSvg(post.topic,post.seed,post.caption,post.author,post.authorId);
      expect(svg).toMatch(/^<svg .*viewBox="0 0 160 160"/);
      expect(svg).not.toMatch(/NaN|undefined/);
      expect(svg.length).toBeGreaterThan(1000);
    }
  });

  it('uses varied illustrations and faces tied to account identity',()=>{
    const posts=[...FEED,...FRIEND_POSTS];
    const scenes=new Set(posts.map(post=>picdaysScene(post.topic,post.seed,post.caption)));
    expect(scenes.size).toBeGreaterThanOrEqual(45);
    expect(new Set(posts.map(post=>picdaysPhotoSvg(post.topic,post.seed,post.caption,post.author,post.authorId))).size).toBeGreaterThanOrEqual(365);
    for(const id of ['featured-yui-live','featured-ren-match','featured-nana-film','haru-park']){
      const post=posts.find(p=>p.id===id)!;
      const face='data-illustrated-face="'+identityHash(post.authorId??post.author)+'"';
      expect(picdaysPhotoSvg(post.topic,post.seed,post.caption,post.author,post.authorId)).toContain(face);
      expect(accountAvatarSvg(post.author,post.authorId)).toContain(face);
    }
    expect(picdaysScene('park',1,'芝生でお昼を食べた')).toBe('park-picnic');
    expect(picdaysScene('study',1,'明日の準備が終わった')).toBe('study-class');
    expect(picdaysScene('pet',1,'ひなたで眠っていた')).toBe('pet-sleep');
    expect(picdaysScene('books',1,'図書館で借りた')).toBe('book-library');
    expect(picdaysScene('train',1,'帰りの電車で一息')).toBe('train-interior');
    console.log('Illustrated scene types used in feed:',scenes.size);
  });
});
