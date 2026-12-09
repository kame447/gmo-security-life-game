import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';
const base=process.env.SLG_URL||'http://127.0.0.1:5392/';
const shots=process.env.SLG_SHOTS;
if(shots)await mkdir(shots,{recursive:true});
const browser=await chromium.launch();
try {
  for(const mobile of [false,true]){
    const prefix=mobile?'mobile':'desktop';
    const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile});
    const page=await context.newPage(),errors=[],external=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(base).origin)external.push(r.url());});
    const press=async locator=>mobile?locator.tap():locator.click();
    const shot=async name=>{if(shots)await page.screenshot({path:shots+'/'+prefix+'-'+name+'.png'});};
    await page.goto(gameplayUrl(base));await page.waitForFunction(()=>!!window.__slg?.game);
    await press(page.locator('#btn-phone'));await page.locator('#phone-device').waitFor();
    await press(page.locator('[data-app="store"]'));await press(page.locator('[data-store-app="picdays"]')); await press(page.locator('[data-store-get="picdays"]'));
    await page.locator('[data-app="picdays"][data-just-installed]').waitFor();
    await press(page.locator('[data-app="picdays"]'));
    await page.locator('[data-app-password="create"]').waitFor();
    await press(page.locator('[data-app-password="create"]').getByRole('button',{name:'戻る',exact:true}));
    const feed=page.locator('[data-feed-total]');await feed.waitFor();
    assert.equal(await feed.getAttribute('data-feed-total'),'375');
    assert.equal(await page.locator('[data-account-avatar="haru"]').count(),0);
    assert.equal(await page.locator('[data-feed-post="featured-yui-live"] [data-photo-scene]').getAttribute('data-photo-scene'),'concert');
    assert.equal(await page.locator('[data-feed-post="featured-ren-match"] [data-photo-scene]').getAttribute('data-photo-scene'),'football');
    await shot('initial');
    for(const [id,name] of [['featured-yui-live','artist'],['featured-ren-match','athlete'],['featured-nana-film','actor'],['featured-kitchen-pasta','food']]){
      const card=page.locator('[data-feed-post="'+id+'"]');
      if(!await card.count())await press(page.locator('[data-feed-more]'));
      await card.scrollIntoViewIfNeeded();
      await shot(name);
      if(shots)await card.screenshot({path:shots+'/'+prefix+'-card-'+name+'.png'});
    }
    const desiredScenes=['park-picnic','study-class','pet-sleep','book-library','train-interior','flower-close'];
    for(let i=0;i<6;i++){
      const available=await page.locator('[data-feed-post] [data-photo-scene]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('data-photo-scene')));
      if(desiredScenes.every(scene=>available.includes(scene)))break;
      await press(page.locator('[data-feed-more]'));
    }
    if(shots)for(const scene of desiredScenes){
      const card=page.locator('[data-feed-post]').filter({has:page.locator('[data-photo-scene="'+scene+'"]')}).first();
      if(await card.count()){await card.scrollIntoViewIfNeeded();await card.screenshot({path:shots+'/'+prefix+'-variety-'+scene+'.png'});}
    }
    // Simulate contacts acquired by the story, preserving the production contact gating.
    await page.evaluate(()=>{
      const phone=window.__slg.game.phone;
      phone.ensureChatThread('friend',{id:'review-friend',name:'ハル',icon:'friend'});
      phone.ensureChatThread('aoi',{id:'school.junior-high.classmate',name:'アオイ',icon:'friend'});
      phone.home();phone.launch('picdays');
    });
    await page.locator('[data-app-password="create"]').waitFor();
    await press(page.locator('[data-app-password="create"]').getByRole('button',{name:'戻る',exact:true}));
    assert.equal(await page.locator('[data-feed-total]').getAttribute('data-feed-total'),'381');
    const haruRing=page.locator('[data-story-index] [data-account-avatar="haru"]');
    const haruPost=page.locator('[data-feed-post="haru-park"] [data-account-avatar="haru"]');
    const avatar=await haruRing.innerHTML();
    assert.equal(await haruPost.innerHTML(),avatar);
    const haruFace=await haruRing.locator('[data-illustrated-face]').getAttribute('data-illustrated-face');
    assert.equal(await page.locator('[data-feed-post="haru-park"] [data-photo-scene] [data-illustrated-face="'+haruFace+'"]').innerHTML(),await haruRing.locator('[data-illustrated-face]').innerHTML());
    await haruPost.scrollIntoViewIfNeeded();await shot('friend-post');
    if(shots)await page.locator('[data-feed-post="haru-park"]').screenshot({path:shots+'/'+prefix+'-card-friend.png'});
    await press(page.locator('[data-story-index]').filter({has:page.locator('[data-account-avatar="haru"]')}));
    const header=page.locator('.story-header [data-account-avatar="haru"]');
    await header.waitFor();assert.equal(await header.innerHTML(),avatar);
    await shot('friend-story');
    await press(page.getByRole('button',{name:'×',exact:true}));
    await press(page.locator('[data-social-tab="friends"]'));await shot('friend-list');
    const friend=page.locator('[data-friend-account="haru"]');
    assert.equal(await friend.locator('[data-account-avatar="haru"]').innerHTML(),avatar);
    await press(friend);
    assert.equal(await page.locator('[data-friend-profile="haru"] [data-account-avatar="haru"]').innerHTML(),avatar);
    await shot('friend-profile');
    await press(page.getByRole('button',{name:'‹ 戻る',exact:true}));
    await press(page.locator('[data-social-tab="feed"]'));
    const aoiCard=page.locator('[data-feed-post="aoi-books"]');
    for(let i=0;i<34&&!(await aoiCard.count());i++){
      const more=page.locator('[data-feed-more]');
      if(!(await more.count()))break;
      await press(more);
    }
    assert.equal(await aoiCard.count(),1);
    const aoiRing=page.locator('[data-story-index] [data-account-avatar="aoi"]');
    const aoiAvatar=await aoiRing.innerHTML();
    assert.equal(await aoiCard.locator('[data-account-avatar="aoi"]').innerHTML(),aoiAvatar);
    const aoiFace=await aoiRing.locator('[data-illustrated-face]').innerHTML();
    assert.equal(await aoiCard.locator('[data-photo-scene] [data-game-sprite="classmate"] [data-illustrated-face]').innerHTML(),aoiFace);
    await aoiCard.scrollIntoViewIfNeeded();
    if(shots)await aoiCard.screenshot({path:shots+'/'+prefix+'-card-aoi.png'});
    await press(page.locator('[data-story-index]').filter({has:page.locator('[data-account-avatar="aoi"]')}));
    assert.equal(await page.locator('.story-header [data-account-avatar="aoi"]').innerHTML(),aoiAvatar);
    assert.equal(await page.locator('[data-story-viewer] [data-photo-scene] [data-game-sprite="classmate"] [data-illustrated-face]').innerHTML(),aoiFace);
    await shot('aoi-story');
    await press(page.getByRole('button',{name:'×',exact:true}));
    await press(page.locator('[data-social-tab="friends"]'));
    await press(page.locator('[data-friend-account="aoi"]'));
    assert.equal(await page.locator('[data-friend-profile="aoi"] [data-account-avatar="aoi"]').innerHTML(),aoiAvatar);
    await shot('aoi-profile');
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    await context.close();
    console.log('PASS '+prefix+' public posts, subject-specific artwork, gated friends, stable avatar in four views, no external requests');
  }
}finally{await browser.close();}
