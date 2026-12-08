import { characterLine, innerLine, narrationLine } from '../../events/dialog';
import type { LifeState } from '../../events/life-state';
import type { StoryChoiceDef, StoryEventDef } from '../score';
import { workCareerGreeting } from './work-followups';
import { workPartnerBudgetChoices } from './work-partner';

const takeoverId = 'story.work.account-takeover';
const aftermathId = 'story.work.invoice-aftermath';
const trainingId = 'story.later.training';
const usbId = 'story.work.usb';
const bankFraudId = 'story.work.bank-fraud';
const livingAway = ['alone', 'move-for-school', 'move-for-work'];

const thesisRecalls: Readonly<Record<string, string>> = {
  deep: '卒業論文で資料の出典や条件を確かめ直した経験を思い出した。後輩にも、確認する順を省かないよう伝えたい。',
  team: '卒業論文でアオイと原稿を読み合った経験を思い出した。後輩にも、周りに見てもらいながら進めてよいと伝えたい。',
  'test-drawing': '卒業制作で案内マップを自分で歩いて直した経験を思い出した。後輩にも、実際に試して確かめるよう伝えたい。',
  'show-drawing': '卒業制作でアオイにマップを歩いてもらった経験を思い出した。後輩にも、周りに見てもらいながら進めてよいと伝えたい。',
  'clarify-handoff': '異動前の引継ぎで、手順を読み直して図にした経験を思い出した。後輩にも、確認する順を省かないよう伝えたい。',
  'share-handoff': '異動前の引継ぎで、同僚とメモを見ながら直した経験を思い出した。後輩にも、周りに見てもらいながら進めてよいと伝えたい。',
};

/** One line that links the first mentoring talk to how the final project of the earlier stage was done. */
function thesisRecall(life: LifeState) {
  const entry = life.history.find(item => item.eventId === 'story.univ.thesis' && item.choiceId && item.choiceId in thesisRecalls);
  return entry?.choiceId ? thesisRecalls[entry.choiceId] : undefined;
}

/** Choice ids may carry an employer prefix (for example `it-hide`). */
const choseEnding = (life: LifeState, eventId: string, ending: string) =>
  life.history.some(entry => entry.eventId === eventId && (entry.choiceId === ending || entry.choiceId?.endsWith('-' + ending)));

/** One line that links the promotion talk to how an earlier mistake or payment incident was handled. */
function promotionLead(life: LifeState) {
  if (choseEnding(life, aftermathId, 'hide')) {
    return narrationLine('取引先の口座の件で降格になったあとも、確認と報告を重ねて信頼を積み直し、少しずつ任される仕事が戻ってきた。');
  }
  if (choseEnding(life, aftermathId, 'report')) {
    return narrationLine('口座の件は減給で済んだ。あのとき早く共有した経験を、今は後輩にも伝えている。');
  }
  if (choseEnding(life, 'story.work.mistake', 'hide')) {
    return narrationLine('配属して間もないころ、書類の数字の間違いを一人で直そうとした反省から、間違いに気づいたらすぐ共有するようにしてきた。');
  }
  if (choseEnding(life, 'story.work.mistake', 'report')) {
    return narrationLine('配属して間もないころ、書類の間違いをすぐ報告できたことが、今も職場での信頼の土台になっている。');
  }
}

const currentChoices: Readonly<Record<string, readonly StoryChoiceDef[]>> = {
  [usbId]: [
    { id: 'plug-report', label: '自席のPCにつなぎ、持ち主の情報を探す', result: [
      'つないだ直後、端末の動きがおかしくなった。作業を止めて情報システムへ連絡し、担当者の指示で端末をネットワークから切り離した。',
      'USBには意図しない処理を起こす仕掛けがあり、社内のほかの端末にも影響が出ていた。担当者に拾った場所と接続した時刻を伝え、調査に協力した。',
      '復旧後、チームで外部機器と落とし物の扱いを確認した。業務は代わりの端末で再開した。',
    ], score: { judgment: 'risky', damage: true, response: true },
    memory: '拾ったUSBメモリを接続して会社の端末に影響が出たが、すぐ作業を止めて連絡し、担当者の指示で切り離して調査に協力した。' },
  ],
  [bankFraudId]: [
    { id: 'delay-review', label: '取引の停止は待ち、家計の記録を先に照合する', result: [
      '取引の停止を依頼する前に、自分の家計の記録を調べることにした。',
      '確認している間にさらに20万円が送られ、合計の被害は40万円になった。その後、銀行に停止と調査を依頼した。',
    ], score: { response: false, damage: true, moneyYen: -400_000 },
    memory: '身に覚えのない送金に気づいたが、記録の照合を優先して停止の依頼が遅れ、被害が広がった。原因の確認は銀行に依頼した。' },
    { id: 'stop-report', label: '取引の停止を依頼し、記録の確認も並行して進める', result: [
      'いつもの銀行窓口から取引の停止と調査を依頼し、認証情報を変更した。警察にも相談し、利用履歴を提出した。',
      'このケースでは、その後の確認で10万円が戻り、差し引きの被害は10万円になった。入力した画面などの記録も調査に渡した。',
    ], score: { response: true, damage: true, moneyYen: -100_000 },
    memory: '身に覚えのない送金には、原因の確定を待たずに銀行へ停止と調査を依頼し、記録を渡した。このケースでは被害の一部が戻った。' },
  ],
  [takeoverId]: [
    { id: 'share', label: '覚えていることと使い回した先を、今すぐ担当者に伝える',
      result: [
        '分かっていることを情報システムの担当者に渡し、不審な接続が止まったことを確認した。',
        '担当者と利用履歴を調べながら、同じパスワードを使っていた先も確認して変更した。二段階認証も新しく設定した。',
        '持ち出された情報の確認と連絡は会社が進めた。自分も事実を記録し、再発防止の見直しに協力した。',
      ], score: { response: true, damage: true, ties: 1 },
      memory: '会社の不正ログインでは、分かっていることをすぐ共有して接続の停止と調査に協力した。' },
    { id: 'delay', label: '自分で記録を調べ終えてから、担当者に詳しい事情を伝える',
      result: [
        '会社は既に把握した接続を止めたが、自分の使い回し先や直前の操作が分からず、調査に時間がかかった。',
        '後から記録を渡し、担当者と認証情報の変更を進めた。次からは、不明な点を残したままでも共有する手順を確認した。',
      ], score: { response: false, damage: true, ties: -1 },
      memory: '不正ログインの調査で、自分の記録をそろえるまで共有を待ち、確認に時間がかかった。' },
  ],
  [aftermathId]: [
    { id: 'share', label: '分かっている記録を渡し、経理の連絡と調査を分担する',
      result: [
        '先輩と経理に、請求書、送金記録、メールをそのまま共有した。経理は銀行と警察への相談を進め、自分と後輩は取引の経緯を整理した。',
        'このケースでは銀行の確認で一部の資金が戻った。会社は取引先への支払いをやり直し、口座変更時の確認方法を見直した。',
      ], score: { response: true, ties: 1 },
      memory: '請求書の被害では、未整理の記録も先に共有し、経理と手分けして対応した。' },
    { id: 'delay', label: '記録を自分でそろえてから、経理へ連絡する',
      result: [
        '先輩には未払いの連絡を伝えたが、送金記録を経理に渡すのを後回しにした。銀行へ相談するまでに時間がかかり、資金の回収は難しくなった。',
        '会社が取引先への支払いと被害の対応を進めた。自分と後輩も記録を渡し、問題に気づいた時点で連絡する手順を確認した。',
      ], score: { response: false, ties: -1 },
      memory: '請求書の被害では、記録をそろえることを優先して経理への連絡が遅れた。' },
  ],
  [trainingId]: [
    { id: 'practice', label: '研修で確認した手順を、普段の業務で実践する',
      result: [
        '研修で、外部の記憶媒体や落とし物を扱う手順と、困ったときの相談先を確認した。',
        '担当業務に戻り、確認した手順を毎日の仕事で守ることにした。改善活動には参加せず、業務で気づいた点を担当者へ伝える。',
      ], score: { judgment: 'safe', growth: 1 },
      memory: '定期研修で確認した安全な手順を、普段の仕事で実践することにした。' },
    { id: 'improve', label: '担当業務と時間を調整して、改善活動にも参加する',
      result: [
        '研修で手順を確認したうえで、上司と担当業務の時間を調整し、改善活動にも加わった。',
        '過去の経験と今の業務を照らし合わせ、迷ったときの相談先や確認手順をチームで使える資料にまとめた。',
      ], score: { judgment: 'safe', growth: 2 },
      memory: '定期研修で学び直し、担当業務と時間を調整して安全な手順の改善にも加わった。' },
  ],
};

/** Add current choices without reinterpreting judgments or memories already stored under old IDs. */
export function workEvaluationEvents(events: readonly StoryEventDef[]): StoryEventDef[] {
  return events.map(event => {
    const additions = currentChoices[event.id];
    if (!additions) return event;
    const old = event.choices ?? [];
    return { ...event, choices: [...old, ...additions.filter(choice => !old.some(saved => saved.id === choice.id))] };
  });
}

type LiveFields = Pick<StoryEventDef, 'intro' | 'choices' | 'prompt'>;

function liveFields(event: StoryEventDef, life: LifeState, moneyYen?: () => number): Partial<LiveFields> {
  switch (event.id) {
    case 'story.work.partner':
      return moneyYen ? { choices: workPartnerBudgetChoices(event, moneyYen()) } : {};
    case usbId:
      return { choices: [...currentChoices[usbId], ...(event.choices ?? []).filter(choice =>
        choice.id !== 'plug' && choice.id !== 'plug-report')] };
    case takeoverId: {
      const setup = life.chose('story.work.account-setup', 'reuse');
      const legacy = life.chose('story.jh.first-account', 'reuse') && life.chose('story.hs.leak-notice', 'ignore');
      return {
        intro: [
          ...(setup && life.experienced('story.work.project')
            ? [narrationLine('担当した案件の報告会から数週間。いつもの仕事をしていると、情報システムの担当者から確認の連絡が来た。')]
            : []),
          'あなたの社内アカウントで、心当たりのない接続と顧客資料の持ち出しが確認されました。いま接続を止めて調べています。',
          ...(setup ? [innerLine('配属時に、社内アカウントにも私用と同じパスワードを設定していた。どのサービスで使ったかも伝えよう。')]
            : legacy ? [innerLine('以前から同じパスワードを使っていた先があり、流出の知らせのあとも変更していなかった。社内の設定も含め、覚えていることを確認しよう。')]
              : []),
          ...(setup ? ['今回はパスワードでの接続で、追加の認証は設定されていませんでした。別のサービスで使っていた認証情報が試された可能性も含め、記録を確認しています。'] : []),
          '原因は調査中です。覚えている操作や設定、気づいたことを、分かる範囲で教えてください。',
        ],
        prompt: '担当者の調査に、どう協力する？', choices: [...currentChoices[takeoverId]],
      };
    }
    case aftermathId:
      return {
        intro: [
          '先週の青葉什器への支払い、先方では入金を確認できないそうだよ。受信した請求書と、実際に送金した記録を確認しよう。',
          'まだ原因は決めつけられない。経理から銀行へ相談してもらう準備と、取引の経緯の確認を手分けしよう。',
        ],
        prompt: '問い合わせを受けて、どう分担する？', choices: [...currentChoices[aftermathId]],
      };
    case 'story.work.account-frozen':
      return { choices: event.choices?.map(choice => ({ ...choice, result: [
        ...choice.result,
        narrationLine('銀行はネットバンキングを含め口座の利用を停止した。給与は人事へ正式な受け取り方法を相談する。'),
      ] })) };
    case bankFraudId:
      return {
        intro: [
          'お客さまの口座から、ネットバンキングで20万円が送金されています。お心当たりはありますか？',
          innerLine('身に覚えがない。以前カフェで認証情報を入力したこともあるが、この通知だけでは原因は分からない。'),
          'まず取引を確認します。利用の停止や認証情報の変更について、銀行のいつもの窓口で手続きを進められます。',
        ],
        choices: [...currentChoices[bankFraudId]],
      };
    case 'story.work.newlife': {
      const apartment = livingAway.some(choice => life.chose('story.univ.living', choice));
      return { intro: [
        narrationLine('カフェで将来の話をしてから数か月。二人で準備を進め、結婚して一緒に暮らし始めた。'),
        narrationLine(apartment
          ? '通勤と家計を比べ、今の隣町のアパートを二人の住まいにすると決めた。管理会社への手続きも済ませた。'
          : 'アオイと両親で暮らし方を相談し、当面は今の実家で一緒に暮らすと決めた。使う部屋と生活費の分担も確認した。'),
        '帰りが遅い日もあるね。無理なく続けられるように、家のことをどう分けようか？',
      ] };
    }
    case 'story.work.job-offer': {
      const remembered = life.relationship('school.university.senior').memories.some(memory => memory.id === 'post-school.career-notes');
      return { intro: [
        remembered ? workCareerGreeting(life) : '今日は来てくれてありがとう。今の仕事で続けたいことや、次に試してみたいことを聞かせて。',
        ...event.intro,
      ] };
    }
    case 'story.work.career-review': {
      const plans = life.chose('story.work.partner', 'marry')
        ? '面談の前に、勤務時間が変わった場合の家事の分担と家計について、アオイと話し合ってきた。'
        : life.chose('story.work.partner', 'career')
          ? 'アオイにも今後の勤務予定を話し、別々の暮らしを続けながら会う時間をどう作るか相談してきた。'
          : undefined;
      return plans ? { intro: [...event.intro, narrationLine(plans)] } : {};
    }
    case 'story.work.welcome':
      if (!life.experienced('story.work.account-sale') || life.experienced('story.work.onboarding')) return {};
      return { intro: [
        narrationLine('配属先の仕事にも少し慣れたころ。終業後、部署のみんなで駅前の居酒屋へ集まった。'),
        '改めて、このチームへようこそ！ 今日はみんなでゆっくり話そう。まずは一言あいさつをお願いします。',
      ] };
    case 'story.work.mentor': {
      const recall = thesisRecall(life);
      return recall ? { intro: [...event.intro, narrationLine(recall)] } : {};
    }
    case 'story.work.next-team':
      return { intro: life.chose('story.work.job-offer', 'move') ? [
        narrationLine('転職を決めてから3か月。前の職場での引き継ぎを終え、同じビル3階の新しい会社で仕事を重ねてきた。'),
        characterLine('こちらの仕事にも慣れてきましたね。これまでの経験をどう生かせたか、今後どんな仕事を続けたいか、一緒に振り返りましょう。', '新しい職場の上司'),
      ] : [
        narrationLine('今の会社で続けると決めてから3か月。上司と役割を相談し、2階のいつもの職場で新しい案件が始まった。'),
        characterLine('続けたいと話していた仕事を、今度は一緒に進めましょう。後輩とも作業を分けていきたいですね。', '職場の先輩'),
      ] };
    case 'story.work.payday':
      if (!life.chose('story.work.account-sale', 'send')) return {};
      return {
        intro: [narrationLine('給与日になった。口座の利用停止に合わせて、人事と銀行へ給与の受け取り方を相談してある。'), ...event.intro],
        choices: event.choices?.map(choice => ({ ...choice, result: [
          narrationLine('凍結した口座への振込は止め、銀行からの案内と人事の手続きに沿って、正式に確認した方法で給与を受け取った。'),
          ...choice.result,
        ] })),
      };
    case 'story.later.promotion': {
      const lead = promotionLead(life);
      if (!life.chose('story.work.job-offer', 'move')) return lead ? { intro: [lead, ...event.intro] } : {};
      return { intro: [
        ...(lead ? [lead] : []),
        narrationLine('前の職場で一緒に働いていた後輩も、自分が転職してから数年後にこの会社へ移ってきた。'),
        '3階のこの会社で一緒に仕事を重ねて、何年もたちましたね。今は私も、入ったばかりの人に仕事を教えています。',
        '上司が、来月の体制について相談したいそうです。課長を引き受ける道も、現場で専門を深める道もあります。',
        'いまのチームだとどちらの人がいても心強いです。あなたはどんな仕事を続けたいですか？',
      ] };
    }
    case 'story.later.home':
      if (!life.chose('story.work.account-frozen', 'explain')) return {};
      return { intro: [
        narrationLine('以前の口座の件は、提出した記録をもとに銀行と確認を進めた。現在の取引と必要な書類をそろえ、改めて住まいの予算を相談する。'),
        innerLine('長く暮らす家をどうしよう。今の家を続けることも含めて考えたい。'),
      ] };
    case 'story.later.home-loan-denied':
      return {
        intro: [
          '住まいの購入を相談するため、家計と口座の書類を確かめた。以前、第三者へ口座を渡した経緯について、提出していない記録が残っていた。',
          '担当窓口と不足する資料を整理した。この物件の購入期限には間に合わないが、記録を提出して確認を進めることはできる。',
          '今回の物件は見送り、手続きを進めながら購入時期と予算を考え直すことになった。',
        ],
        choices: event.choices?.map(choice => ({ ...choice, result: choice.id === 'give-up' ? [
          '不足していた記録を担当窓口へ提出した。今回の物件は見送り、当面は今の住まいで暮らすことにした。',
          '確認が必要な点は窓口とやり取りを続け、住まいは暮らしの変化に合わせてまた考えることにした。',
        ] : [
          '不足していた記録を提出して確認を進め、購入時期を延ばして家計と物件の条件を見直した。',
          'その後も貯金を続け、数年後、予算に合う小さな中古の家を現金で購入した（-1,500,000円）。',
        ] })),
      };
    default: return {};
  }
}

const connectedEvents = new Set([
  usbId, bankFraudId,
  takeoverId, aftermathId, 'story.work.account-frozen', 'story.work.partner', 'story.work.newlife', 'story.work.job-offer', 'story.work.welcome',
  'story.work.next-team', 'story.work.payday', 'story.work.mentor', 'story.work.career-review',
  trainingId, 'story.later.promotion', 'story.later.home', 'story.later.home-loan-denied',
]);

/** Read history when a scene opens, including choices made since this catalog was constructed. */
export function bindWorkHistory(events: readonly StoryEventDef[], life: LifeState, moneyYen?: () => number): StoryEventDef[] {
  return events.map(event => !connectedEvents.has(event.id) ? event : {
    ...event,
    get intro() { return liveFields(event, life, moneyYen).intro ?? event.intro; },
    get choices() { return liveFields(event, life, moneyYen).choices ?? event.choices; },
    get prompt() { return liveFields(event, life, moneyYen).prompt ?? event.prompt; },
  });
}
