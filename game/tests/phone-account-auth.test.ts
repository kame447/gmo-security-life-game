import { registerGameAccount, latestAppCode } from './helpers/game-account';
import { describe, expect, it } from 'vitest';
import { EmailLoginCodes, EMAIL_CODE_MAX_ATTEMPTS, EMAIL_CODE_TTL_MS, GAME_MAIL_ADDRESS, reusedPasswordServices } from '../src/phone/account-auth';
import { PHONE_CONTENT } from '../src/phone/content';
import { PhoneModel } from '../src/phone/model';
import { parseInstalledApps } from '../src/phone/installed-apps';

const a='a'.repeat(64), b='b'.repeat(64);
const fixture = (clock=()=>100_000) => {
  const phone=new PhoneModel(PHONE_CONTENT,{initialOwned:true,epochClock:clock});
  phone.open();
  for(const id of ['picdays','class-puzzle'] as const){
    expect(phone.launch('store')).toBe(true);
    expect(phone.installApp(id)).toBe(true);
    expect(phone.launch(id)).toBe(true);
    if(id==='class-puzzle') expect(registerGameAccount(phone, 'class-puzzle', a)).toBe(true);
    expect(phone.navigate('preferences')).toBe(true);
    if(id==='picdays') expect(registerGameAccount(phone,id,a)).toBe(true);
  }
  return phone;
};
const logout = (phone:PhoneModel,id:'picdays'|'class-puzzle') => {
  expect(phone.launch(id)).toBe(true);
  expect(phone.navigate('preferences')).toBe(true);
  expect(phone.signOutApp(id)).toBe(true);
  expect(phone.launch(id)).toBe(true);
};
const latestCode = (phone:PhoneModel) => {
  const mail=phone.mails.find(item=>item.subject==='ログイン認証コード');
  expect(mail?.to).toBe(GAME_MAIL_ADDRESS);
  expect(mail?.read).toBe(false);
  const code=mail?.body.match(/認証コード：([0-9]{6})/)?.[1];
  expect(code).toMatch(/^[0-9]{6}$/);
  return code!;
};

describe('game-local email codes',()=>{
  it('preserves leading zeroes, binds the code to a service and consumes it once',()=>{
    const codes=new EmailLoginCodes<'picdays'|'class-puzzle'>(()=>0.000001);
    const {code}=codes.issue('picdays',100);
    expect(code).toBe('000001');
    expect(codes.verify('class-puzzle',code,101)).toBe('restart');
    expect(codes.verify('picdays','000000',101)).toBe('invalid');
    expect(codes.verify('picdays',code,101)).toBe('verified');
    expect(codes.verify('picdays',code,101)).toBe('restart');
  });
  it('expires, replaces and limits incorrect guesses',()=>{
    let n=0;
    const codes=new EmailLoginCodes<'picdays'>(()=>++n/100);
    const first=codes.issue('picdays',100);
    const second=codes.issue('picdays',101);
    expect(first.mailId).not.toBe(second.mailId);
    expect(first.code).not.toBe(second.code);
    expect(codes.verify('picdays',first.code,102)).toBe('invalid');
    expect(codes.verify('picdays',second.code,101+EMAIL_CODE_TTL_MS)).toBe('restart');
    const third=codes.issue('picdays',200);
    for(let i=1;i<=EMAIL_CODE_MAX_ATTEMPTS;i++)
      expect(codes.verify('picdays','999999',201)).toBe(i===EMAIL_CODE_MAX_ATTEMPTS?'restart':'invalid');
    expect(codes.verify('picdays',third.code,201)).toBe('restart');
    codes.issue('picdays',300); codes.cancel('picdays');
    expect(codes.has('picdays')).toBe(false);
  });
  it('detects identical game tokens across service identifiers',()=>{
    expect(reusedPasswordServices({game:{token:a},sns:{token:a},work:{token:b}})).toEqual(['game','sns']);
    expect(reusedPasswordServices({game:{token:a},work:{token:b}})).toEqual([]);
  });
});
describe('phone authentication integration',()=>{
  it('requires verified game mail before either new account exists and enables two-step authentication',()=>{
    let now=100_000;
    const phone=new PhoneModel(PHONE_CONTENT,{initialOwned:true,epochClock:()=>now});
    phone.open();
    for(const id of ['picdays','class-puzzle'] as const){
      phone.launch('store');phone.installApp(id);phone.launch(id);
      expect(phone.startAppRegistration(id,a,'real@mail.com')).toBe('invalid');
      expect(phone.appHasAccount(id)).toBe(false);
      expect(phone.startAppRegistration(id,a,GAME_MAIL_ADDRESS)).toBe('code-sent');
      expect(phone.appHasAccount(id)).toBe(false);
      expect(phone.appRegistrationCodePending(id)).toBe(true);
      expect(phone.setAppPassword(id,a)).toBe(false);
      const code=latestAppCode(phone,id,'アカウント登録認証コード');
      expect(code).toMatch(/^[0-9]{6}$/);
      expect(phone.verifyAppRegistrationCode(id,code==='000000'?'000001':'000000')).toBe('invalid');
      expect(phone.appHasAccount(id)).toBe(false);
      const restored=new PhoneModel(PHONE_CONTENT,{initialOwned:false,saved:phone.save(),epochClock:()=>now});
      restored.open();restored.launch(id);
      expect(restored.appHasAccount(id)).toBe(false);
      expect(restored.verifyAppRegistrationCode(id,code)).toBe('restart');
      phone.launch('mail');expect(phone.verifyAppRegistrationCode(id,code)).toBe('restart');
      phone.launch(id);now+=EMAIL_CODE_TTL_MS;
      expect(phone.verifyAppRegistrationCode(id,code)).toBe('restart');
      expect(phone.appHasAccount(id)).toBe(false);
      expect(registerGameAccount(phone,id,a)).toBe(true);
      expect(phone.appTwoStepEnabled(id)).toBe(true);
      expect(phone.appNeedsLogin(id)).toBe(false);
    }
  });
  it('registers PicDays directly from the feed without visiting privacy settings',()=>{
    const phone=new PhoneModel(PHONE_CONTENT,{initialOwned:true});
    phone.open();phone.launch('store');phone.installApp('picdays');phone.launch('picdays');
    expect(phone.currentScreen?.id).toBe('feed');
    expect(registerGameAccount(phone, 'picdays', a)).toBe(true);
    expect(phone.currentScreen?.id).toBe('feed');
    expect(phone.appNeedsLogin('picdays')).toBe(false);
    expect(phone.socialPrivacy).toEqual({privateAccount:false,posts:'public',stories:'public'});
    expect(phone.setSocialPrivacy({privateAccount:true,posts:'friends',stories:'private'})).toBe(false);
    expect(phone.setAppPassword('picdays',b,a)).toBe(false);
    expect(phone.navigate('preferences')).toBe(true);
    expect(phone.setSocialPrivacy({privateAccount:true,posts:'friends',stories:'private'})).toBe(true);
    expect(phone.socialPrivacy.privateAccount).toBe(true);
  });

  it('requires both credentials, then a correct code from the in-game inbox when enabled',()=>{
    const phone=fixture();
    expect(phone.appsWithReusedPasswords).toEqual(['picdays','class-puzzle']);
    phone.launch('picdays'); phone.navigate('preferences');
    expect(phone.setAppTwoStep('picdays',true)).toBe(true);
    logout(phone,'picdays');
    const count=phone.mails.length;
    expect(phone.signInApp('picdays',a,'other@life-mail.example')).toBe('invalid');
    expect(phone.signInApp('picdays',b,GAME_MAIL_ADDRESS)).toBe('invalid');
    expect(phone.mails.length).toBe(count);
    expect(phone.signInApp('picdays',a,GAME_MAIL_ADDRESS)).toBe('code-sent');
    expect(phone.appNeedsLogin('picdays')).toBe(true);
    expect(phone.appLoginCodePending('picdays')).toBe(true);
    expect(phone.publishDefaultSocialPost('park')).toBe(false);
    const code=latestCode(phone);
    const incorrect=code==='000000'?'000001':'000000';
    expect(phone.verifyAppLoginCode('picdays',incorrect)).toBe('invalid');
    expect(phone.launch('mail')).toBe(true);
    expect(phone.verifyAppLoginCode('picdays',code)).toBe('restart');
    expect(phone.launch('picdays')).toBe(true);
    expect(phone.verifyAppLoginCode('picdays',code)).toBe('verified');
    expect(phone.appNeedsLogin('picdays')).toBe(false);
    expect(phone.verifyAppLoginCode('picdays',code)).toBe('restart');
    expect(phone.publishDefaultSocialPost('park')).toBe(true);
    expect(phone.appTwoStepEnabled('class-puzzle')).toBe(true);
    const restored=new PhoneModel(PHONE_CONTENT,{initialOwned:false,saved:phone.save()});
    restored.open(); restored.launch('picdays');
    expect(restored.appNeedsLogin('picdays')).toBe(false);
    expect(restored.appTwoStepEnabled('picdays')).toBe(true);
  });
  it('keeps logout after reload and invalidates unfinished challenges on restart',()=>{
    let now=100_000;
    const phone=fixture(()=>now);
    expect(phone.setAppTwoStep('class-puzzle',true)).toBe(true);
    logout(phone,'class-puzzle');
    expect(phone.signInApp('class-puzzle',a,GAME_MAIL_ADDRESS)).toBe('code-sent');
    const code=latestCode(phone);
    const restored=new PhoneModel(PHONE_CONTENT,{initialOwned:false,saved:phone.save(),epochClock:()=>now});
    restored.open(); restored.launch('class-puzzle');
    expect(restored.appNeedsLogin('class-puzzle')).toBe(true);
    expect(restored.appLoginCodePending('class-puzzle')).toBe(false);
    expect(restored.verifyAppLoginCode('class-puzzle',code)).toBe('restart');
    expect(restored.signInApp('class-puzzle',a,GAME_MAIL_ADDRESS)).toBe('code-sent');
    const newCode=latestCode(restored);
    now+=EMAIL_CODE_TTL_MS;
    expect(restored.verifyAppLoginCode('class-puzzle',newCode)).toBe('restart');
    expect(restored.appNeedsLogin('class-puzzle')).toBe(true);
  });
  it('preserves remembered Class Puzzle sessions from the previous save format',()=>{
    const installedApps={v:1,installed:['picdays','class-puzzle'],accounts:{
      picdays:{token:a,rememberSignIn:true},'class-puzzle':{token:b,rememberSignIn:true}
    }};
    const phone=new PhoneModel(PHONE_CONTENT,{initialOwned:false,saved:{v:1,owned:true,installedApps}});
    phone.open();phone.launch('class-puzzle');
    expect(phone.appNeedsLogin('class-puzzle')).toBe(false);
    expect(phone.installedAppState.accounts?.['class-puzzle']).toEqual({token:b,email:GAME_MAIL_ADDRESS,twoStep:false,signedIn:true});
    expect(phone.appNeedsLogin('picdays')).toBe(true);
    phone.navigate('preferences');
    expect(phone.signOutApp('class-puzzle')).toBe(true);
    const restored=new PhoneModel(PHONE_CONTENT,{initialOwned:false,saved:phone.save()});
    expect(restored.appNeedsLogin('class-puzzle')).toBe(true);
  });
  it('migrates token-only accounts on the first successful email/password login',()=>{
    const phone=fixture();
    const saved=phone.save();
    saved.installedApps!.accounts={picdays:{token:a},'class-puzzle':{token:b}};
    const restored=new PhoneModel(PHONE_CONTENT,{initialOwned:false,saved});
    restored.open();restored.launch('picdays');
    expect(restored.appNeedsLogin('picdays')).toBe(true);
    expect(restored.appTwoStepEnabled('picdays')).toBe(false);
    expect(restored.signInApp('picdays',a,GAME_MAIL_ADDRESS)).toBe('authenticated');
    expect(restored.installedAppState.accounts?.picdays).toEqual({token:a,email:GAME_MAIL_ADDRESS,twoStep:false,signedIn:true});
    expect(restored.appsWithReusedPasswords).toEqual([]);
    const invalid=parseInstalledApps({...saved.installedApps,accounts:{picdays:{token:a,email:'real@mail.com',signedIn:true,twoStep:true}}});
    expect(invalid?.accounts?.picdays).toEqual({token:a});
  });
});
