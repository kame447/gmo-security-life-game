import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { gameplayUrl } from './lib/gameplay-url.mjs';
import { registerGameFixture, useGameRegistrationFixture } from './lib/game-registration-fixture.mjs';

const base = new URL(process.env.SLG_URL || 'http://127.0.0.1:5198');
const url = gameplayUrl(new URL('/?localReview=hs-start',base));
const shots = process.env.SLG_SHOTS;
if (shots) await mkdir(shots, {recursive:true});
const browser = await chromium.launch();
try {
  for (const mobile of [false,true]) {
    const context = await browser.newContext({viewport: mobile ? {width:390,height:844}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile});
    try {
      await useGameRegistrationFixture(context,base);
      const page = await context.newPage();
      const errors = [];
      const shot = async name => {
        if (shots) await page.screenshot({path:shots+'/'+(mobile?'mobile':'desktop')+'-'+name+'.png'});
      };
      page.on('pageerror',error=>errors.push(error.message));
      // Isolated review save, using the same world and save constructor as the game.
      await page.goto(new URL('/review.html',base).href);
      await page.evaluate(async () => {
        const {buildWorld} = await import('/src/world/index.ts');
        const {createDevStartSave} = await import('/src/app/dev-start.ts');
        const {STORY_EXPERIENCES} = await import('/src/story/experience/integration.ts');
        const {PhoneModel} = await import('/src/phone/model.ts');
        const {PHONE_CONTENT} = await import('/src/phone/content.ts');
        const {LocalSaveStore} = await import('/src/app/local-save.ts');
        const world=buildWorld(), save=createDevStartSave(world,'hs-start');
        const steps=STORY_EXPERIENCES.layout.stages[1].steps;
        save.story.stepsDone=steps.slice(0,steps.findIndex(s=>s.eventId==='story.hs.sns-profile')).map(s=>s.eventId);
        const device=new PhoneModel(PHONE_CONTENT,{initialOwned:true,saved:save.phone});
        device.exchangeFriendContact('aoi'); device.exchangeFriendContact('haru'); save.phone=device.save();
        const result=new LocalSaveStore('slg-map-save-v1.review.hs-start').save(save);
        if(!result.ok) throw Error(JSON.stringify(result));
      });
      const press = target => {
        const element=typeof target==='string'?page.locator(target):target;
        return mobile?element.tap():element.click();
      };
      const step=()=>page.evaluate(()=>window.__slgStory?.currentStep?.eventId);
      await page.goto(url);
      await page.waitForFunction(()=>window.__slgStory?.currentStep?.eventId==='story.hs.sns-profile');
      assert.equal(await page.locator('#life-choice').isVisible(),false);
      await press('#btn-phone'); await press('[data-app="messages"]');
      await press(page.getByText('アオイ',{exact:true}).first());
      await page.getByText(/さっき話したPicDaysの案内/).waitFor();
      await press('#phone-home'); await press('[data-app="store"]'); await press('[data-store-app="picdays"]'); await press('[data-store-get="picdays"]');
      await press('[data-app="picdays"]');
      await page.locator('[data-app-password="create"]').waitFor();
      assert.equal(await page.locator('[data-feed-total]').count(),0);
      await shot('registration');
      await registerGameFixture(page,press,'picdays','fictional-picdays-demo');
      await press(page.getByRole('button',{name:'プロフィールを編集',exact:true}));
      await page.locator('[data-picdays-profile-editor] input[name="pet"]').check();
      await page.locator('[data-picdays-profile-audience]').selectOption('public');
      await press('[data-picdays-profile-save]');
      assert.equal(await step(),'story.hs.sns-profile');
      await press('[data-social-tab="friends"]');
      assert.equal(await page.locator('[data-friend-account="aoi"]').count(),0);
      await page.locator('[data-friend-search-input]').fill('not-a-friend');
      await press('[data-friend-search] button[type="submit"]');
      await page.getByText('見つかりませんでした。名前かIDを確かめてね。').waitFor();
      assert.equal(await page.locator('[data-friend-account]').count(),0);
      await page.locator('[data-friend-search-input]').fill(mobile?'アオイ':'@aoi_notes');
      await press('[data-friend-search] button[type="submit"]');
      await page.locator('[data-friend-account="aoi"]').waitFor();
      await shot('search');
      await press('[data-friend-account="aoi"]');
      assert.equal(await step(),'story.hs.sns-profile');
      assert.equal(await page.evaluate(()=>window.__slg.game.phone.picDaysProgress.followedAoi),false);
      await shot('before-follow');
      await press('[data-friend-follow="aoi"]');
      await shot('followed');
      await press('#phone-close');
      await page.waitForFunction(()=>window.__slgStory?.choices['story.hs.sns-profile']==='public-pet');
      assert.notEqual(await step(),'story.hs.sns-profile');
      await page.reload();
      await page.waitForFunction(()=>window.__slgStory?.choices['story.hs.sns-profile']==='public-pet');
      console.log('PASS '+(mobile?'mobile':'desktop')+': invitation, app registration, profile, follow, progression, reload');
      // Move the isolated review save to the existing culture-festival step, retaining the actual account.
      await page.goto(new URL('/review.html',base).href);
      await page.evaluate(async()=>{
        const {STORY_EXPERIENCES}=await import('/src/story/experience/integration.ts');
        const key='slg-map-save-v1.review.hs-start',save=JSON.parse(localStorage.getItem(key));
        const steps=STORY_EXPERIENCES.layout.stages[1].steps;
        save.story.stepsDone=steps.slice(0,steps.findIndex(s=>s.eventId==='story.hs.photo')).map(s=>s.eventId);
        save.story.choices['story.hs.trip-photo']='ask';
        delete save.story.pendingHomeReturn;
        localStorage.setItem(key,JSON.stringify(save));
      });
      await page.goto(url);
      await page.waitForFunction(()=>window.__slgStory?.currentStep?.eventId==='story.hs.photo');
      await press('#btn-phone'); await press('[data-app="picdays"]');
      await press(page.getByRole('button',{name:'文化祭の写真を投稿する',exact:true}));
      await press('[data-region="name-tag"]');
      await page.locator('#evidence-audience').selectOption('public');
      await press(page.getByRole('button',{name:'投稿する',exact:true}));
      await page.getByText('文化祭の写真を投稿しました。').waitFor();
      await press('#phone-close');
      await page.waitForFunction(()=>window.__slgStory?.choices['story.hs.photo']==='public-partial');
      assert.deepEqual(errors,[]);
      console.log('PASS '+(mobile?'mobile':'desktop')+': actual festival photo, masking, public choice');
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
