import { prepareMailView } from './phone-mail';
import { memoCardArt } from './memolink-art';
import './memolink.css';
import { copiedGameMailAddress } from './phone-mail-clipboard';
import type { PhoneModel } from '../phone/model';
import { fictionalAccountToken } from '../phone/fictional-account-token';
import type { Audience, StoreAppId } from '../phone/installed-apps';
import { SOFTWARE_UPDATE_RELEASE, SOFTWARE_UPDATE_SCREEN } from '../phone/software-update';
import { renderPermissionSettings } from '../story/experience/jh-account-controls';

const names: Record<StoreAppId,string> = {picdays:'PicDays','class-puzzle':'メモリンク'};
const audienceLabels: Record<Audience,string> = {public:'全員',friends:'友達だけ',private:'自分だけ'};
const el = <K extends keyof HTMLElementTagNameMap>(tag:K, cls='',text?:string):HTMLElementTagNameMap[K] => {
  const node=document.createElement(tag); node.className=cls; if(text!==undefined)node.textContent=text; return node;
};
const button=(label:string, fn:()=>void, cls='social-button')=>{
  const b=el('button',cls,label); b.type='button'; b.addEventListener('click',fn); return b;
};
const gameToken = fictionalAccountToken;
/** メモリンクと PicDays の新規登録・変更で使う、ゲーム内専用の半角数字4桁。ログインの入力には当てない（旧セーブの既存パスワードを受け付けるため）。 */
const APP_PIN4=/^[0-9]{4}$/;
export const APP_PIN4_HINT='4桁の数字を入力してください';
function passwordField(label:string, key:string){
  const wrapper=el('label','settings-field',label), input=el('input','game-password');
  input.type='password'; input.autocomplete='off'; input.spellcheck=false; input.maxLength=64; input.dataset.passwordField=key;
  wrapper.append(input); return {wrapper,input};
}
function memoRegistrationHeader(root:HTMLElement,verifying:boolean):void{
  root.classList.add('memo-registration');
  const hero=el('header','memo-registration-hero');
  const art=el('div','memo-hero-cards memo-registration-cards');
  art.setAttribute('aria-hidden','true');
  for(const value of [5,0,1]){
    const card=el('div','memo-hero-card');card.append(memoCardArt(value));art.append(card);
  }
  hero.append(art,el('div','memo-wordmark','MEMOLINK'),el('h1','','メモリンク'),
    el('p','memo-registration-tagline','記憶をつなぎ、勝利をつかめ。'));
  const steps=el('div','memo-registration-steps');
  steps.setAttribute('aria-label',verifying?'ステップ2 / 2：メール認証':'ステップ1 / 2：アカウント登録');
  for(const [index,label] of ['アカウント登録','メール認証'].entries()){
    const step=el('span','memo-registration-step');
    if(index===Number(verifying))step.setAttribute('aria-current','step');
    step.append(el('span','memo-registration-step-number',String(index+1)),el('span','',label));
    steps.append(step);
  }
  root.append(hero,steps);
}
function renderLoginCode(model:PhoneModel,id:StoreAppId,onDone:()=>void,onCancel:()=>void,registering=false):HTMLElement{
  const root=el('section','social-app settings-password'); root.dataset.appPassword='code'; root.dataset.brand=id;
  if(registering)root.dataset.registrationCode='';
  if(id==='class-puzzle'&&registering)memoRegistrationHeader(root,true);
  else root.append(el('h1','',names[id]));
  root.append(el('h2','',registering?'メールアドレスの確認・二段階認証':'二段階認証'),el('p','social-muted','入力したメールアドレスに6桁の認証コードを送りました。メールを確認してから、このアプリに戻って入力してください。'));
  if(registering)root.append(el('p','social-muted','認証すると登録が完了し、次回からのログインでも二段階認証が有効になります。'));
  const form=el('form','settings-form'), label=el('label','settings-field','6桁の認証コード'), input=el('input','game-password');
  input.type='text'; input.inputMode='numeric'; input.autocomplete='off'; input.maxLength=6; input.pattern='[0-9]{6}'; input.required=true; input.dataset.loginCode='';
  label.append(input);
  const status=el('p','social-muted');status.setAttribute('role','status');
  const submit=el('button','social-primary','認証する');submit.type='submit';submit.dataset.codeSubmit='';
  const restart=()=>{
    if(registering){
      model.cancelAppRegistration(id);model.openAppRegistration(id);
      root.replaceWith(renderAppPassword(model,id,'create',onDone,onCancel));
    }else{model.cancelAppLogin(id);onDone();}
  };
  form.append(label,status,submit,button('メールを確認',()=>{prepareMailView(model,true);model.launch('mail');}),button('最初からやり直す',restart),button('キャンセル',()=>{if(registering)model.cancelAppRegistration(id);else model.cancelAppLogin(id);onCancel();}));
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const result=registering?model.verifyAppRegistrationCode(id,input.value.trim()):model.verifyAppLoginCode(id,input.value.trim());input.value='';
    if(result==='verified')onDone();
    else if(result==='restart'){status.textContent='期限切れ、または試行回数の上限です。最初からやり直してください。';submit.disabled=true;}
    else status.textContent='認証コードが違います。';
  });
  root.append(form);return root;
}
export function renderAppPassword(model:PhoneModel,id:StoreAppId,mode:'create'|'change'|'login',onDone:()=>void,onCancel:()=>void):HTMLElement{
  if(mode==='login'&&model.appLoginCodePending(id))return renderLoginCode(model,id,onDone,onCancel);
  if(mode==='create'&&model.appRegistrationCodePending(id))return renderLoginCode(model,id,onDone,onCancel,true);
  const root=el('section','social-app settings-password'); root.dataset.appPassword=mode; root.dataset.brand=id;
  if(id==='class-puzzle'&&mode==='create')root.dataset.puzzleSetup='';
  const title=mode==='login'?'ログイン':mode==='change'?'パスワードを変更':'アカウントを作成';
  if(id==='class-puzzle'&&mode==='create')memoRegistrationHeader(root,false);
  else root.append(el('h1','',names[id]));
  root.append(el('h2','',title),el('p','social-muted',mode==='login'?'ゲーム内のメールアドレスとパスワードを入力してください。':'このゲームの中だけで使う、4桁の数字を決めてください。実際に使っているパスワードは入力しないでください。'));
  const form=el('form','settings-form'); form.autocomplete='off';
  const email=el('input','game-password');email.type='email';email.autocomplete='off';email.spellcheck=false;email.maxLength=80;email.dataset.accountEmail='';
  email.setAttribute('autocapitalize','none');
  if(mode!=='change'){
    email.required=true; const field=el('label','settings-field','メールアドレス');field.append(email);form.append(field);
    if(mode==='create')form.append(el('p','social-muted','自分のメールアドレスはメールアプリのアカウント情報で確認できます。'),
      button('メールアプリで確認',()=>{if(model.openAppRegistration(id)){prepareMailView(model);model.launch('mail');}}));
    const paste=button('貼り付け',()=>{
      const address=copiedGameMailAddress(model);
      if(address){email.value=address;email.focus();email.dispatchEvent(new Event('input',{bubbles:true}));}
    });
    paste.dataset.mailAddressPaste='';
    paste.disabled=!copiedGameMailAddress(model);
    form.append(paste);
  }
  const old=mode==='change'?passwordField('現在のパスワード','old'):undefined;
  const pw=passwordField(mode==='login'?'パスワード':mode==='create'?'パスワードを決める':'新しいパスワード','new');
  const confirm=mode==='login'?undefined:passwordField('確認のためもう一度入力','confirm');
  if(old)form.append(old.wrapper);form.append(pw.wrapper);if(confirm)form.append(confirm.wrapper);
  const status=el('p','social-muted');status.setAttribute('role','status');
  // 新規登録と変更だけ4桁の数字にする。入力の途中では何も出さず、入力欄を離れたときと送信のときだけ、控えめに知らせる。
  const pinCheck=mode!=='login';
  const pinHint=el('p','social-muted app-pin4-hint');pinHint.setAttribute('role','status');pinHint.hidden=true;pinHint.dataset.pinHint='';
  const showPinHint=(on:boolean)=>{pinHint.hidden=!on;pinHint.textContent=on?APP_PIN4_HINT:'';};
  if(pinCheck){
    for(const field of [pw,confirm])if(field){
      field.input.inputMode='numeric';field.input.maxLength=4;field.input.pattern='[0-9]{4}';
      field.input.addEventListener('input',()=>{if(!pinHint.hidden&&APP_PIN4.test(pw.input.value))showPinHint(false);});
    }
    pw.input.addEventListener('blur',()=>{if(pw.input.value.length&&!APP_PIN4.test(pw.input.value))showPinHint(true);});
    pw.wrapper.append(pinHint);
  }
  const submit=el('button','social-primary',mode==='login'?'ログイン':mode==='create'?'認証コードを送信':'保存する');submit.type='submit';submit.dataset.passwordSubmit='';
  form.append(status,submit,button('戻る',()=>{if(mode==='create')model.cancelAppRegistration(id);onCancel();}));
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(submit.disabled)return;
    const value=pw.input.value;
    if(pinCheck&&!APP_PIN4.test(value)){showPinHint(true);pw.input.focus();return;}
    if(!value.length){status.textContent='パスワードを入力してください。';return;}
    if(confirm&&value!==confirm.input.value){status.textContent='確認の入力が一致しません。';return;}
    submit.disabled=true;
    try{
      const token=await gameToken(value), previous=old?await gameToken(old.input.value):undefined;
      if(!root.isConnected)return;
      const result=mode==='login'?model.signInApp(id,token,email.value):mode==='create'?model.startAppRegistration(id,token,email.value):(model.setAppPassword(id,token,previous)?'authenticated':'invalid');
      for(const field of [old,pw,confirm])if(field)field.input.value='';
      if(result==='code-sent'&&mode==='create'){
        if(root.isConnected)root.replaceWith(renderAppPassword(model,id,mode,onDone,onCancel));
      }else if(result==='authenticated'||result==='code-sent')onDone();
      else status.textContent=result==='unavailable'?'通信状態を確認してから再試行してください。':mode==='create'?'ゲーム内の自分のメールアドレスを確認してください。':'メールアドレスまたはパスワードが違います。';
    }catch{status.textContent='設定を保存できませんでした。';}
    finally{submit.disabled=false;}
  });
  root.append(form);return root;
}
export function renderPhoneSettings(model:PhoneModel,onPin:()=>void):HTMLElement{
  const root=el('section','social-app settings-app');root.dataset.phoneSettings='';
  const draw=()=>{
    root.replaceChildren();root.append(el('h1','','設定'));
    const lock=el('section','settings-group');lock.append(el('h2','','画面ロック'));
    const configured=model.screenPinStatus==='configured';
    const pin=button(configured?'暗証番号を変更':'暗証番号を設定',onPin,'settings-row');pin.dataset.pinConfigure='';
    // 手動のロックボタンは置かない。暗証番号を設定すると、閉じて60秒後と再読み込み時に自動でロックされる。
    lock.append(pin);
    const mail=el('section','settings-group');mail.append(el('h2','','メール'),button('アカウント情報を確認',()=>model.launch('mail'),'settings-row'));
    root.append(lock,mail);
    const software = el('section', 'settings-group');
    const update = button('ソフトウェアアップデート', () => model.navigate(SOFTWARE_UPDATE_SCREEN), 'settings-row');
    update.dataset.softwareUpdateOpen = '';
    software.append(update);
    root.append(software);
  };
  draw();return root;
}

export function renderSoftwareUpdate(model: PhoneModel): HTMLElement {
  const root = el('section', 'social-app settings-app');
  root.dataset.softwareUpdate = model.softwareUpdate?.status ?? 'current';
  const update = model.softwareUpdate;
  const installed = update?.status === 'installed';
  const version = installed ? SOFTWARE_UPDATE_RELEASE.version : SOFTWARE_UPDATE_RELEASE.previousVersion;
  const details = el('section', 'settings-group');
  details.append(el('p', '', '現在のバージョン：' + version));
  if (!update || installed) {
    details.append(el('p', '', installed ? 'アップデートが完了しました。' : '利用できるアップデートはありません。'));
  } else {
    const availability = el('p', '', '');
    availability.dataset.softwareUpdateAvailability = '';
    availability.setAttribute('role', 'status');
    const apply = button('アップデートを実行', () => model.installSoftwareUpdate(), 'social-primary');
    apply.dataset.softwareUpdateInstall = '';
    details.append(el('h2', '', 'バージョン ' + SOFTWARE_UPDATE_RELEASE.version),
      el('p', '', SOFTWARE_UPDATE_RELEASE.description), availability, apply);
    if (update.status === 'available') {
      const defer = button('あとで', () => model.deferSoftwareUpdate());
      defer.dataset.softwareUpdateDefer = '';
      details.append(defer);
    }
  }
  root.append(button('‹ 設定に戻る', () => model.back()), el('h1', '', 'ソフトウェアアップデート'), details);
  return root;
}
export function renderAppSettings(model:PhoneModel,id:StoreAppId):HTMLElement{
  const root=el('section','social-app settings-app');root.dataset.appSettings=id;
  const draw=()=>{
    root.replaceChildren();
    root.append(button('‹ 戻る',()=>model.back()),el('h1','','設定'),el('p','social-muted',names[id]));
    if(id==='picdays'){
      const privacy=el('section','settings-group'),p=model.socialPrivacy;
      privacy.append(el('h2','','プライバシー'));
      const account=button(p.privateAccount?'非公開アカウント（鍵付き）':'公開アカウント',()=>{model.setSocialPrivacy({...p,privateAccount:!p.privateAccount});draw();},'settings-row');
      account.dataset.privacyAccount='';account.setAttribute('aria-pressed',String(p.privateAccount));privacy.append(account);
      for(const [key,label] of [['posts','投稿の公開範囲'],['stories','ストーリーの公開範囲']] as const){
        privacy.append(el('p','',label));const group=el('div','settings-audience');
        for(const value of ['public','friends','private'] as const){
          const b=button(audienceLabels[value],()=>{model.setSocialPrivacy({...p,[key]:value});draw();});
          b.dataset.privacyKind=key;b.dataset.audience=value;b.setAttribute('aria-pressed',String(p[key]===value));group.append(b);
        }
        privacy.append(group);
      }
      privacy.append(el('p','social-muted',p.privateAccount?'非公開中は全員向けの投稿・ストーリーも友達に限られます。':'公開範囲の変更は次回の投稿から反映されます。'));
      root.append(privacy);
    }
    if (id === 'class-puzzle' && model.appHasAccount(id)) {
      const privacy = el('section','settings-group'), p = model.memoLinkPrivacy;
      privacy.append(el('h2','','プライバシー'));
      const ranking = button('ランキングに参加：'+(p.ranking?'オン':'オフ'),()=>{
        if(model.setMemoLinkPrivacy({...p,ranking:!p.ranking}))draw();
      },'settings-row');
      ranking.dataset.memoRankingSetting='';ranking.setAttribute('aria-pressed',String(p.ranking));
      const history = button('対戦履歴を公開：'+(p.history?'オン':'オフ'),()=>{
        if(model.setMemoLinkPrivacy({...p,history:!p.history}))draw();
      },'settings-row');
      history.dataset.memoHistorySetting='';history.setAttribute('aria-pressed',String(p.history));history.disabled=!p.ranking;
      privacy.append(ranking,el('p','social-muted','24枚対戦の表示名と最高得点を全員向けに掲載します。オフにすると一覧から外れます。'),
        history,el('p','social-muted','ランキングのプロフィールに直近の対戦相手と得点を掲載します。'));
      root.append(privacy);
    }
    const account=el('section','settings-group');account.append(el('h2','','アカウント'));
    const exists=model.appHasAccount(id);
    const row=button(exists?'パスワードを変更':'アカウントを作成',()=>{
      root.replaceChildren(renderAppPassword(model,id,exists?'change':'create',draw,draw));
    },'settings-row');row.dataset.settingPassword=id;account.append(row);
    if(exists&&!model.appNeedsLogin(id)){
      account.append(el('p','social-muted',model.gameMailAddress));
      const enabled=model.appTwoStepEnabled(id);
      const step=button('二段階認証：'+(enabled?'オン':'オフ'),()=>{if(model.setAppTwoStep(id,!enabled))draw();},'settings-row');
      step.dataset.appTwoStep=id;step.setAttribute('aria-pressed',String(enabled));
      account.append(step,el('p','social-muted','オンにすると再ログイン時にメールの認証コードが必要になります。'));
      const out=button('ログアウト',()=>{if(model.signOutApp(id))model.back();},'settings-row');out.dataset.appLogout=id;account.append(out);
    }
    root.append(account);
    if (id === 'class-puzzle') {
      const group = el('section', 'settings-group');
      const permissions = button('追加機能の権限', () => {
        const view = el('section', 'phone-permission-view');
        view.dataset.puzzlePermissions = '';
        const form = el('div');
        renderPermissionSettings(form, choice => {
          if (model.setPuzzlePermissions(choice)) draw();
        }, { current: model.puzzlePermissions });
        view.append(button('‹ アプリの設定に戻る', draw), form);
        root.replaceChildren(view);
      }, 'settings-row');
      permissions.dataset.puzzlePermissionsOpen = '';
      const current = model.puzzlePermissions;
      group.append(permissions, el('p', 'social-muted',
        current === 'allow' ? '追加機能の権限を許可済み' : current === 'deny' ? '追加機能の権限は未許可' : '追加機能の権限は未設定'));
      root.append(group);
    }
  };
  draw();return root;
}
