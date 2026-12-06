import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';

const url=gameplayUrl(process.env.SLG_URL||'http://127.0.0.1:5392/');
const shots=process.env.SLG_SHOTS;
if(shots)await mkdir(shots,{recursive:true});
const browser=await chromium.launch();
try{
  for(const mobile of [false,true]){
    const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile});
    const page=await context.newPage(),errors=[],external=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(url).origin)external.push(r.url());});
    const press=async s=>mobile?page.locator(s).tap():page.locator(s).click();
    const shot=async name=>{if(shots)await page.screenshot({path:shots+'/'+(mobile?'mobile':'desktop')+'-'+name+'.png'});};
    const open=async()=>{await page.waitForFunction(()=>!!window.__slg?.game);await press('#btn-phone');await page.locator('#phone-device').waitFor();};
    const install=async id=>{await press('[data-app="store"]');await press('[data-store-app="'+id+'"]');await page.locator('[data-app="'+id+'"][data-just-installed]').waitFor();await shot('install-'+id);await page.waitForTimeout(520);};
    await page.goto(url);await open();
    assert.equal(await page.locator('[data-app="picdays"]').count(),0);
    assert.equal(await page.locator('[data-app="class-puzzle"]').count(),0);
    await press('[data-app="store"]');await shot('store');await press('#phone-home');
    await install('picdays');await install('class-puzzle');await shot('home');
    await press('[data-app="picdays"]');await page.locator('[data-social-app]').waitFor();await shot('sns-feed');
    assert.equal(await page.locator('[data-feed-total]').getAttribute('data-feed-total'),'363');
    assert.equal(await page.locator('[data-story-index]').count(),18);
    await press('[data-story-index="0"]');await shot('story-view');await page.getByRole('button',{name:'×',exact:true}).click();
    await press('[data-social-like="town-park"]');assert.equal(await page.locator('[data-social-like="town-park"]').getAttribute('aria-pressed'),'true');
    await press('[data-social-follow="town-park"]');await press('[data-social-tab="following"]');assert.equal(await page.locator('[data-feed-post]').count(),1);
    await press('[data-social-tab="feed"]');await press('[data-feed-more]');assert.equal(await page.locator('[data-feed-post]').count(),24);
    await page.getByRole('button',{name:'新しい投稿',exact:true}).click();
    await press('[data-topic="town"]');await shot('sns-compose');await press('[data-social-publish]');
    assert.equal(await page.locator('[data-post-id]').first().getAttribute('data-effective-audience'),'public');
    await press('[data-social-tab="feed"]');await press('[data-story-add]');await press('[data-topic="sky"]');await press('[data-social-publish]');
    await page.locator('[data-own-story]').waitFor();await press('[data-own-story]');await shot('own-story');await page.getByRole('button',{name:'×',exact:true}).click();
    await press('#phone-home');await press('[data-app="settings"]');await shot('device-settings');
    assert.equal(await page.locator('[data-privacy-account]').count(),0);
    assert.equal(await page.locator('[data-setting-password]').count(),0);
    await press('#phone-home');await press('[data-app="picdays"]');await press('[data-app-preferences="picdays"]');await shot('settings-public');
    assert.equal(await page.locator('[data-privacy-account]').getAttribute('aria-pressed'),'false');
    await press('[data-privacy-account]');await press('[data-privacy-kind="posts"][data-audience="friends"]');await press('[data-privacy-kind="stories"][data-audience="private"]');await shot('settings-private');
    await press('#phone-home');await press('[data-app="picdays"]');await press('[data-social-tab="mine"]');
    assert.equal(await page.locator('[data-post-id]').first().getAttribute('data-effective-audience'),'friends');
    await page.getByRole('button',{name:'新しい投稿',exact:true}).click();await press('[data-topic="food"]');await press('[data-social-publish]');
    assert.equal(await page.locator('[data-post-id]').first().getAttribute('data-effective-audience'),'friends');
    await press('#phone-home');await press('[data-app="class-puzzle"]');await shot('match-menu');
    await press('[data-match-friends]');assert.equal(await page.locator('[data-match-friend="haru"]').count(),0);
    await page.getByRole('button',{name:'‹ 戻る',exact:true}).click();
    await press('[data-match-random]');await shot('game');
    assert.match(await page.locator('[data-opponent]').getAttribute('data-opponent'),/^random-/);
    assert.ok(!(await page.locator('[data-puzzle-app]').innerText()).includes('NPC'));
    let turns=0,npcSeen=false;
    while(turns++<100){
      const turn=page.locator('[data-puzzle-turn]');
      await page.waitForFunction(()=>document.querySelector('[data-puzzle-turn]')?.getAttribute('data-puzzle-turn')!=='npc');
      if(await turn.getAttribute('data-puzzle-turn')==='finished')break;
      const enabled=page.locator('[data-puzzle-tile]:not(:disabled)');
      await enabled.first().click();
      if(await turn.getAttribute('data-puzzle-turn')==='player')await enabled.first().click();
      if(await turn.getAttribute('data-puzzle-turn')==='npc'){
        if(!npcSeen){await shot('npc-turn');npcSeen=true;}
        await page.waitForFunction(()=>document.querySelector('[data-puzzle-turn]')?.getAttribute('data-puzzle-turn')!=='npc');
      }
    }
    assert.equal(await page.locator('[data-puzzle-turn]').getAttribute('data-puzzle-turn'),'finished');
    assert.equal(await page.locator('[data-owner]').count(),12);await shot('game-result');
    await press('[data-puzzle-restart]');assert.equal(await page.locator('[data-owner]').count(),0);
    await press('[data-match-lobby]');
    for(const id of ['picdays','class-puzzle']){
      await press('#phone-home');await press('[data-app="'+id+'"]');
      if(id==='picdays'){
        await press('[data-social-tab="mine"]');
        assert.equal(await page.locator('[data-app-settings]').count(),0);
        await press('[data-social-register]');
        assert.equal(await page.locator('[data-privacy-account]').count(),0);
      }else{
        await press('[data-app-preferences="'+id+'"]');await shot('app-settings-'+id);
        assert.equal(await page.locator('[data-setting-password]').count(),1);
        assert.equal(await page.locator('[data-pin-configure]').count(),0);
        assert.equal(await page.locator('[data-privacy-account]').count(),0);
        await press('[data-setting-password="'+id+'"]');
      }
      await page.locator('[data-password-field="new"]').fill('fictional-demo-704');
      await page.locator('[data-password-field="confirm"]').fill('fictional-demo-704');
      await shot('account-'+id);await press('[data-password-submit]');
      if(id==='picdays'){
        await page.locator('[data-story-index]').first().waitFor();
        assert.equal(await page.locator('[data-app-settings]').count(),0);
        assert.equal(await page.locator('[data-privacy-account]').count(),0);
      }else await page.locator('[data-setting-password="'+id+'"]').waitFor();
    }
    const saved=await page.evaluate(()=>window.__slg.game.phone.save().installedApps);
    assert.equal(saved.accounts.picdays.token,saved.accounts['class-puzzle'].token);
    assert.ok(!JSON.stringify(saved).includes('fictional-demo-704'));
    assert.equal(saved.puzzle.completed,1);
    assert.equal(saved.stories[0].audience,'public');
    await press('#phone-close');await page.reload();await open();
    await press('[data-app="picdays"]');await page.locator('[data-social-app]').waitFor();
    await press('[data-app-preferences="picdays"]');
    await press('[data-app-two-step="picdays"]');
    assert.equal(await page.locator('[data-app-two-step="picdays"]').getAttribute('aria-pressed'),'true');
    await press('[data-app-logout="picdays"]');
    await page.locator('[data-app-password="login"]').waitFor();
    await page.locator('[data-account-email]').fill('player@life-mail.example');
    await page.locator('[data-password-field="new"]').fill('fictional-demo-704');await press('[data-password-submit]');
    await page.locator('[data-app-password="code"]').waitFor();await shot('two-step-code');
    await page.getByRole('button',{name:'メールを確認',exact:true}).click();
    const mail=page.locator('[data-mail^="login-code-picdays-"]').first();
    await mail.waitFor();await mail.click();await shot('two-step-mail');
    const detail=await page.locator('[data-mail-detail]').innerText();
    const code=detail.match(/認証コード：([0-9]{6})/)?.[1];assert.ok(code);
    await press('#phone-home');await press('[data-app="picdays"]');
    await page.locator('[data-login-code]').fill(code==='000000'?'000001':'000000');
    await press('[data-code-submit]');
    await page.getByRole('status').filter({hasText:'認証コードが違います。'}).waitFor();
    await page.locator('[data-login-code]').fill(code);await press('[data-code-submit]');
    await page.locator('[data-social-app]').waitFor();
    assert.equal(await page.locator('[data-social-like="town-park"]').getAttribute('aria-pressed'),'true');
    await press('[data-social-tab="mine"]');assert.equal(await page.locator('[data-post-id]').count(),2);
    assert.equal(await page.locator('[data-post-id]').first().getAttribute('data-effective-audience'),'friends');
    await press('#phone-home');await press('[data-app="class-puzzle"]');await page.locator('[data-puzzle-app]').waitFor();
    assert.match(await page.locator('.puzzle-app .social-muted').last().innerText(),/対戦成績/);
    // Isolated contact fixture: exercise the exact in-game contact API, never the user's save.
    // The unit test separately uses the actual junior-high story invitation.
    await page.evaluate(()=>{
      const phone=window.__slg.game.phone;
      phone.ensureChatThread('friend',{id:'review-friend',name:'ハル',icon:'friend'});
      phone.ensureChatThread('aoi',{id:'school.junior-high.classmate',name:'アオイ',icon:'friend'});
    });
    await press('[data-match-friends]');await shot('friend-match');
    assert.equal(await page.locator('[data-match-friend]').count(),2);
    await press('[data-match-friend="haru"]');await shot('haru-match');
    assert.equal(await page.locator('[data-opponent]').getAttribute('data-opponent'),'haru');
    assert.ok(!(await page.locator('[data-puzzle-app]').innerText()).includes('NPC'));
    await press('#phone-home');await press('[data-app="picdays"]');await shot('friend-feed');
    assert.equal(await page.locator('[data-feed-total]').getAttribute('data-feed-total'),'369');
    await press('[data-social-tab="friends"]');await shot('friend-accounts');
    assert.equal(await page.locator('[data-friend-account]').count(),2);
    await press('[data-friend-account="haru"]');await shot('haru-profile');
    await press('[data-friend-follow="haru"]');
    assert.equal(await page.locator('[data-friend-follow="haru"]').innerText(),'フォロー中');
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    console.log('PASS '+(mobile?'mobile':'desktop')+' home install, 363 SNS posts, stories, privacy, NPC duel, email/password, two-step code and session save');
    await context.close();
  }
}finally{await browser.close();}
