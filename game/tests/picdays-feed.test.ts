import { describe, expect, it } from 'vitest';
import { FEED, FRIEND_POSTS, STORY_FEED, parseInstalledApps } from '../src/phone/installed-apps';
import { FEATURED_POSTS, PUBLIC_ACCOUNTS, mixFriendPosts, picdaysScene, publicAccount } from '../src/phone/picdays-catalog';
import { accountAvatarSvg, picdaysPhotoSvg } from '../src/ui/picdays-art';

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
  it('maps caption subjects to different compositions and renders every feed item',()=>{
    expect(picdaysScene('park',1,'ベンチで休憩')).toBe('park-bench');
    expect(picdaysScene('park',1,'ブランコで遊んだ')).toBe('park-play');
    expect(picdaysScene('cafe',1,'ケーキを食べた')).toBe('cake');
    expect(picdaysScene('train',1,'窓から見える景色')).toBe('train-window');
    expect(picdaysScene('town',1,'ライブ会場')).toBe('concert');
    expect(picdaysPhotoSvg('park',1,'ベンチ')).not.toBe(picdaysPhotoSvg('park',1,'ブランコ'));
    expect(new Set(FEATURED_POSTS.map(post=>picdaysScene(post.topic,post.seed,post.caption))).size).toBeGreaterThanOrEqual(10);
    for(const post of [...FEED,...FRIEND_POSTS]){
      const svg=picdaysPhotoSvg(post.topic,post.seed,post.caption);
      expect(svg).toMatch(/^<svg .*viewBox="0 0 160 160"/);
      expect(svg).not.toMatch(/NaN|undefined/);
      expect(svg.length).toBeGreaterThan(1000);
    }
  });
});
