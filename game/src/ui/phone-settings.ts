import type { PhoneModel } from '../phone/model';
import { GAME_MAIL_ADDRESS } from '../phone/account-auth';
import { fictionalAccountToken } from '../phone/fictional-account-token';
import type { Audience, StoreAppId } from '../phone/installed-apps';
import { SOFTWARE_UPDATE_RELEASE, SOFTWARE_UPDATE_SCREEN } from '../phone/software-update';
import { renderPermissionSettings } from '../story/experience/jh-account-controls';

const names: Record<StoreAppId,string> = {picdays:'PicDays','class-puzzle':'クラスパズル'};
const audienceLabels: Record<Audience,string> = {public:'全員',friends:'友達だけ',private:'自分だけ'};
const el = <K extends keyof HTMLElementTagNameMap>(tag:K, cls='',text?:string):HTMLElementTagNameMap[K] => {
  const node=document.createElement(tag); node.className=cls; if(text!==undefined)node.textContent=text; return node;
};
const button=(label:string, fn:()=>void, cls='social-button')=>{
  const b=el('button',cls,label); b.type='button'; b.addEventListener('click',fn); return b;
};
const gameToken = fictionalAccountToken;
export function renderClassPuzzleSetup(model: PhoneModel): HTMLElement {
  const root = el('section', 'social-app settings-password');
  root.dataset.puzzleSetup = '';
  const number = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  const password = 'lime-cloud-' + String(number).padStart(6, '0');
  const passwordText = el('code', 'puzzle-setup-password', password);
  passwordText.dataset.puzzleSetupPassword = '';
  const status = el('p', 'social-muted');
  status.setAttribute('role', 'status');
  const register = button('アカウントを作成', async () => {
    register.disabled = true;
    try {
      const token = await gameToken(password);
      if (root.isConnected && !model.registerClassPuzzle(token)) {
        status.textContent = 'アカウントを登録できませんでした。';
      }
    } catch {
      status.textContent = 'アカウントを登録できませんでした。';
    } finally {
      register.disabled = false;
    }
  }, 'social-primary');
  register.dataset.puzzleRegister = '';
  root.append(el('h1', '', names['class-puzzle']), el('h2', '', '初回設定'),
    el('p', '', '対戦を始めるには、このアプリのアカウントを作成します。'),
    el('p', '', 'メールアドレス：' + model.gameMailAddress),
    el('p', '', 'これはゲーム専用のパスワードです。自分でログアウトした後に使います。'),
    passwordText, register, status);
  return root;
}

function passwordField(label:string, key:string){
  const wrapper=el('label','settings-field',label), input=el('input','game-password');
  input.type='password'; input.autocomplete='off'; input.spellcheck=false; input.maxLength=64; input.dataset.passwordField=key;
  wrapper.append(input); return {wrapper,input};
}
function renderLoginCode(model:PhoneModel,id:StoreAppId,onDone:()=>void,onCancel:()=>void):HTMLElement{
  const root=el('section','social-app settings-password'); root.dataset.appPassword='code';
  root.append(el('h1','',names[id]),el('h2','','二段階認証'),el('p','social-muted',model.gameMailAddress+' に認証コードを送りました。メールを確認してから、このアプリに戻って入力してください。'));
  const form=el('form','settings-form'), label=el('label','settings-field','6桁の認証コード'), input=el('input','game-password');
  input.type='text'; input.inputMode='numeric'; input.autocomplete='off'; input.maxLength=6; input.pattern='[0-9]{6}'; input.required=true; input.dataset.loginCode='';
  label.append(input);
  const status=el('p','social-muted');status.setAttribute('role','status');
  const submit=el('button','social-primary','認証する');submit.type='submit';submit.dataset.codeSubmit='';
  const restart=()=>{model.cancelAppLogin(id);onDone();};
  form.append(label,status,submit,button('メールを確認',()=>model.launch('mail')),button('最初からやり直す',restart),button('キャンセル',()=>{model.cancelAppLogin(id);onCancel();}));
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const result=model.verifyAppLoginCode(id,input.value.trim());input.value='';
    if(result==='verified')onDone();
    else if(result==='restart'){status.textContent='期限切れ、または試行回数の上限です。最初からやり直してください。';submit.disabled=true;}
    else status.textContent='認証コードが違います。';
  });
  root.append(form);return root;
}
export function renderAppPassword(model:PhoneModel,id:StoreAppId,mode:'create'|'change'|'login',onDone:()=>void,onCancel:()=>void):HTMLElement{
  if(mode==='login'&&model.appLoginCodePending(id))return renderLoginCode(model,id,onDone,onCancel);
  const root=el('section','social-app settings-password'); root.dataset.appPassword=mode;
  const title=mode==='login'?'ログイン':mode==='change'?'パスワードを変更':'アカウントを作成';
  root.append(el('h1','',names[id]),el('h2','',title),el('p','social-muted',mode==='login'?'ゲーム内のメールアドレスとパスワードを入力してください。':'このゲームの中だけで使うパスワードを決めてください。実際に使っているものは入力しないでください。'));
  const form=el('form','settings-form'); form.autocomplete='off';
  const email=el('input','game-password');email.type='email';email.autocomplete='off';email.spellcheck=false;email.maxLength=80;email.dataset.accountEmail='';
  email.setAttribute('autocapitalize','none');
  if(mode==='create'){email.value=GAME_MAIL_ADDRESS;email.readOnly=true;}
  if(mode!=='change'){email.required=true;const field=el('label','settings-field','メールアドレス');field.append(email);form.append(field);}
  const old=mode==='change'?passwordField('現在のパスワード','old'):undefined;
  const pw=passwordField(mode==='login'?'パスワード':'新しいパスワード','new');
  const confirm=mode==='login'?undefined:passwordField('確認のためもう一度入力','confirm');
  if(old)form.append(old.wrapper);form.append(pw.wrapper);if(confirm)form.append(confirm.wrapper);
  const status=el('p','social-muted');status.setAttribute('role','status');
  const submit=el('button','social-primary',mode==='login'?'ログイン':'保存する');submit.type='submit';submit.dataset.passwordSubmit='';
  form.append(status,submit,button('戻る',onCancel));
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(submit.disabled)return;
    const value=pw.input.value;
    if(!value.length){status.textContent='パスワードを入力してください。';return;}
    if(confirm&&value!==confirm.input.value){status.textContent='確認の入力が一致しません。';return;}
    submit.disabled=true;
    try{
      const token=await gameToken(value), previous=old?await gameToken(old.input.value):undefined;
      if(!root.isConnected)return;
      const result=mode==='login'?model.signInApp(id,token,email.value):(model.setAppPassword(id,token,previous)?'authenticated':'invalid');
      for(const field of [old,pw,confirm])if(field)field.input.value='';
      if(result==='authenticated'||result==='code-sent')onDone();
      else status.textContent=result==='unavailable'?'通信状態を確認してから再試行してください。':'メールアドレスまたはパスワードが違います。';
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
    lock.append(pin);
    if(configured){const b=button('画面をロック',()=>model.lockScreen(),'settings-row');b.dataset.pinLock='';lock.append(b);}
    const mail=el('section','settings-group');mail.append(el('h2','','ゲーム内メールアドレス'),el('p','',model.gameMailAddress));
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
