import { characterLine, innerLine, narrationLine } from '../../events/dialog';
import type { LifeState } from '../../events/life-state';
import type { StoryChoiceDef, StoryEventDef } from '../score';
import { LATER_CHILD_GAME_LIVE_CHOICES, LATER_NEPHEW_GAME_LIVE_CHOICES } from './later-game';
import { LATER_PARENT_LIVE_CHOICES, LATER_PARENT_VISIT_CHOICE, LATER_PARENT_STAY_CHOICE } from './later-parents';
import { LATER_REFUND_LIVE_CHOICES, LATER_REFUND_REPORT_CHOICE, laterRefundAftermathIntro, laterRefundLiveChoices } from './later-refund-call';

const homeId = 'story.later.home';
const loanId = 'story.later.home-loan-denied';
const awayChoices = ['alone', 'move-for-school', 'move-for-work'];

const housingChoices: Readonly<Record<string, StoryChoiceDef>> = {
  [homeId]: {
    id: 'plan', label: '今の家で暮らしながら、購入計画を立てる',
    result: [
      '通勤や家族との行き来を考え、住まいに求める条件を整理した。毎月残せる額と、購入に必要な費用も相談した。',
      '今の住まいで暮らしながら貯金を続け、無理なく進められる時期に計画を見直すことにした。',
    ],
    score: { growth: 1, ties: 1 }, memory: '今の家で暮らしながら、将来の住まいの購入計画を立てた。',
  },
  [loanId]: {
    id: 'replan', label: '未提出資料の確認を進め、購入時期と予算を見直す',
    result: [
      '担当窓口と不足する記録を確認し、手元にある資料を提出した。残る確認も窓口と進めることにした。',
      '今の住まいで暮らしを続け、購入時期と予算を組み直した。確認に必要な時間も含め、次の相談日を決めた。',
    ],
    score: { growth: 1, ties: 1 }, memory: '口座の記録の確認を進め、今の住まいで暮らしながら購入時期と予算を見直した。',
  },
};

const trainingChoices: StoryChoiceDef[] = [
  {
    id: 'defer-review', label: '研修は受け、自分の取扱い手順の見直しは保留する',
    result: [
      '必要な研修は受けたが、自分の作業で誰に報告・確認するかを整理しないまま、担当業務に戻った。',
      '受講した内容を日々の手順に落とし込む作業は、まだ残っている。',
    ],
    score: { judgment: 'normal' }, memory: '定期研修を受け、自分の取扱い手順の見直しは保留した。',
  },
  {
    id: 'review-procedure', label: '取扱い手順を見直し、対策案を共有する',
    result: [
      '作業時間を調整し、今の職場の報告先と、端末に接続する前の確認手順を整理した。',
      '困ったときに手順を見返せるよう、担当者と内容を確かめてチームに共有した。以前の経験を、今の対策に生かせた。',
    ],
    score: { judgment: 'safe', growth: 2 }, memory: '定期研修を機に、今の職場で使う報告先と接続前の確認手順を見直した。',
  },
];

const grandchildPhotoChoice: StoryChoiceDef = {
  id: 'photo-learning', label: '写真を撮りながら、孫の見つけた使い方も教わる',
  result: [
    '孫と並んで家族の写真を撮り、どの写真を残すか一緒に選んだ。孫が見つけた撮り方も教えてもらった。',
    '家族に見せる写真を二人で選び、「次に遊びに来たときも撮ろう」と約束した。',
  ],
  score: { ties: 1, growth: 1 }, memory: '孫と家族の写真を撮り、孫が見つけた撮り方も教わった。',
};

/** Changed meanings use new IDs; all previously saved scores and memories remain available. */
export function laterEvaluationEvents(events: readonly StoryEventDef[]): StoryEventDef[] {
  return events.map(event => {
    const additions = event.id === 'story.later.parents' ? LATER_PARENT_LIVE_CHOICES
      : event.id === 'story.later.refund-aftermath' ? [LATER_REFUND_REPORT_CHOICE]
      : event.id === 'story.later.refund-call' ? LATER_REFUND_LIVE_CHOICES
      : event.id === 'story.later.child-game' ? LATER_CHILD_GAME_LIVE_CHOICES.filter(choice => !choice.defer)
      : event.id === 'story.later.nephew-game' ? LATER_NEPHEW_GAME_LIVE_CHOICES.filter(choice => !choice.defer)
      : event.id === 'story.later.training' ? trainingChoices
      : event.id === 'story.later.grandchild' ? [grandchildPhotoChoice]
      : housingChoices[event.id] ? [housingChoices[event.id]] : [];
    const old = event.choices ?? [];
    const missing = additions.filter(choice => !old.some(saved => saved.id === choice.id));
    return missing.length ? { ...event, choices: [...old, ...missing] } : event;
  });
}

type LiveFields = Pick<StoryEventDef, 'title' | 'speaker' | 'intro' | 'prompt' | 'choices'>;

function liveFields(event: StoryEventDef, life: LifeState, moneyYen?: () => number): Partial<LiveFields> {
  const movedJob = life.chose('story.work.job-offer', 'move');
  const staying = life.chose('story.later.retire', 'stay');
  const retired = life.chose('story.later.retire', 'retire');
  const currentHome = awayChoices.some(choice => life.chose('story.univ.living', choice))
    ? '隣町のアパート' : '実家';

  switch (event.id) {
    case 'story.later.parents':
      return { choices: [LATER_PARENT_VISIT_CHOICE, LATER_PARENT_STAY_CHOICE] };
    case 'story.later.child-game':
      return { choices: LATER_CHILD_GAME_LIVE_CHOICES };
    case 'story.later.nephew-game':
      return { choices: LATER_NEPHEW_GAME_LIVE_CHOICES };
    case 'story.later.refund-call':
      return { choices: laterRefundLiveChoices(life, moneyYen) };
    case 'story.later.refund-aftermath':
      return {
        intro: laterRefundAftermathIntro(life),
        choices: event.choices?.map(choice => choice.id === 'police' ? LATER_REFUND_REPORT_CHOICE : choice),
      };
    case 'story.later.training':
      return {
        title: '経験を今の手順に生かす',
        intro: [
          narrationLine('仕事を重ね、今年も職場の定期セキュリティ研修の日を迎えた。落とし物や外部の記憶媒体を扱う手順を確かめる。'),
          innerLine(movedJob
            ? '以前の職場で、拾ったUSBメモリをつないだことがあった。当時の調査と対応は済んでいる。今度は今の職場の手順を確認しよう。'
            : '若いころ、この職場で拾ったUSBメモリをつないだことがあった。当時の調査と対応は済んでいる。仕事のやり方が変わった今も、同じことを防ぐ手順を確かめたい。'),
          '落とし物の報告先や、端末につなぐ前の確認先は、現在の担当業務でも使える形になっていますか。自分の手順を見直しましょう。',
        ],
        prompt: '研修を受けたあと、自分の手順をどうする？',
        choices: trainingChoices,
      };
    case homeId:
      return {
        title: 'これからの住まい', speaker: '自分',
        intro: [
          narrationLine(`仕事と家の暮らしを重ね、これからも住み続ける場所を考えるようになった。現在は${currentHome}で暮らしている。`),
          ...(life.chose('story.work.account-frozen', 'explain') ? [
            narrationLine('以前の口座の件は、記録を提出して銀行と確認を進めてきた。現在の取引と必要な書類をそろえ、改めて住まいの予算を相談する。'),
          ] : [narrationLine('家計と住まいの情報を整理し、購入する場合の予算や手続きについて相談した。')]),
          ...(life.chose('story.work.payday', 'save')
            ? [narrationLine('働き始めのころに作った貯金の習慣を続けてきた。購入に回せる額も、毎月の記録から確かめられる。')]
            : life.chose('story.work.payday', 'balance')
              ? [narrationLine('働き始めのころから、楽しみに使う分と残す分を分けてきた。住まいの予算も、同じ考え方で決めたい。')] : []),
          innerLine('今の家での暮らしも大切にしながら、仕事や家族の予定に合う住まいを考えたい。'),
        ],
        prompt: 'これからの住まいを、どう考える？',
        choices: [housingChoices[homeId], ...(event.choices ?? []).filter(choice => choice.id === 'rent').map(choice => ({
          ...choice, result: [
            `住み慣れた${currentHome}での暮らしを続けることにした。購入を急がず、これからの生活に使える貯金を残しておく。`,
          ],
        }))],
      };
    case loanId: {
      const submitted = life.chose('story.work.account-frozen', 'explain');
      return {
        title: '住まいの計画と記録の確認', speaker: '銀行の担当者',
        intro: [
          narrationLine(`これからの住まいを考え、${currentHome}で家計と口座の書類を整理した。気になった物件について、銀行の正式な窓口に電話で相談した。`),
          submitted
            ? '以前に提出された記録も確認しています。追加で必要な資料があり、この物件の購入期限までには確認が終わらない見込みです。'
            : '以前、第三者へ口座を渡した経緯について、未提出の記録が残っています。不足する資料を一緒に確認しましょう。',
          '今回はこの物件の期限に間に合いませんが、必要な記録をそろえて確認を進められます。次の相談では、購入時期と予算も改めて考えましょう。',
        ],
        prompt: '記録の確認と、住まいの計画をどう進める？',
        choices: [...(event.choices ?? []).filter(choice => choice.id === 'give-up').map(choice => ({
          ...choice, label: '記録の確認を進め、当面は今の住まいを続ける', result: [
            '今回の物件は見送り、今の住まいで暮らし続けることにした。不足する記録は窓口と確認し、提出を進める。',
            '今後の購入は決めずに、暮らしが変わったときにまた考えることにした。',
          ],
        })), housingChoices[loanId]],
      };
    }
    case 'story.later.retire':
      return {
        title: '定年後の働き方', speaker: '職場の後輩',
        intro: [
          narrationLine(movedJob
            ? '3階の会社に移ってからも長く仕事を続け、定年を迎える年になった。上司と人事に今後の条件を確かめ、後輩と引き継ぎの予定を話す。'
            : '仕事と家の予定を調整しながら年月を重ね、定年を迎える年になった。上司と人事に今後の条件を確かめ、後輩と引き継ぎの予定を話す。'),
          life.chose('story.later.promotion', 'mentor')
            ? '相談する時間を作ってもらえたおかげで、今は私もチームの仕事をまとめられるようになりました。'
            : life.chose('story.later.promotion', 'expert')
              ? '一緒に確かめた手順が、今も仕事の助けになっています。これからは私たちが次の人へ伝えていきます。'
              : 'これまで教わったことを、今度は私たちが次の人へ伝えていきます。引き継ぐ資料も、一緒に確かめましょう。',
          '週3日の相談役として続けることも、ここで退職することもできるんですね。これからの暮らしは、どう過ごしたいですか。',
        ],
        prompt: '引き継ぎを終えたあと、どう働く？',
        choices: event.choices?.map(choice => choice.id === 'stay' ? {
          ...choice, label: '週3日の仕事を続け、後輩の相談に乗る', result: [
            '日々の担当を後輩へ引き継ぎ、週3日は相談役として働くことにした。数か月が過ぎ、その間に得た収入を家計に加えた（+500,000円）。',
            '新しい勤務のペースもつかめてきた。仕事のない日をどう使うか、この先の一週間の予定を組み直してみよう。',
          ],
        } : choice.id === 'retire' ? {
          ...choice, label: '退職して、家や自分の楽しみに時間を使う', result: [
            '後輩と資料を確かめ、引き継ぎを終えて退職した。退職金を受け取り、これからの生活費を整理した（+1,000,000円）。',
            '毎朝の出勤がなくなり、平日の過ごし方も変わる。まずは自分のための予定を一つ考えてみよう。',
          ],
        } : choice),
      };
    case 'story.later.week':
      return {
        intro: [
          narrationLine(staying
            ? '週3日の勤務にも慣れ、仕事のない日に自分の予定を入れられるようになった。'
            : retired
              ? '最後の出勤日を終え、家で過ごす平日が増えた。'
              : 'これからの暮らしに合わせ、一週間の予定を見直すことにした。'),
          narrationLine('家で予定と書類を整理した。定期的に届く役場の医療費通知は、窓口の連絡先が分かるよう封筒ごと棚に置いた。'),
          innerLine('家のことを済ませたら、空いている時間に何をしてみよう。小さな楽しみから始めたい。'),
        ],
      };
    case 'story.later.partner-time':
      return {
        intro: [
          narrationLine('今年も結婚記念日が近づいた。これからの予定を見ながら、アオイと二人で話す時間を取った。'),
          staying ? '週3日の仕事のペースにも慣れてきたね。今度の仕事のない日に、二人で何かしない？'
            : retired ? '出勤のない暮らしにも少し慣れたね。今度は二人で、ゆっくり過ごす日も作りたいな。'
              : '仕事や家のことで忙しい日もあったね。今度は二人で、ゆっくり過ごす日も作りたいな。',
          life.chose('story.work.newlife', 'weekend')
            ? '結婚したころ、週末に一緒に料理したね。今度の記念日は、どう過ごそうか？'
            : life.chose('story.work.newlife', 'share')
              ? '冷蔵庫に家事の分担表を貼ったころが懐かしいね。今度の記念日は、どう過ごそうか？'
              : '二人で暮らし始めたころのこと、覚えてる？ 今度の記念日は、どう過ごそうか？',
        ],
        choices: event.choices?.map(({ payUpToBalance: _legacyPartialPayment, ...choice }) => choice),
      };
    case 'story.later.grandchild': {
      const familyMemory = ['rules', 'configure-approval'].some(choice => life.chose('story.later.child-game', choice))
        ? '子どもの購入履歴を一緒に見て、使い方を話し合った日のことを思い出した。孫にも、困ったときは一緒に確かめようと伝えたい。'
        : ['scold', 'pause-device'].some(choice => life.chose('story.later.child-game', choice))
          ? 'かつて、子どもと話し合う前に端末を預かったことを思い出した。今度は、困ったことを話しやすい相手でいたい。'
          : '自分も、分からないことを周りに尋ねながら端末を使ってきた。孫とも、教え合いながら楽しめそうだ。';
      return {
        intro: [
          narrationLine('家の端末で遊んでいた子どもも、今は親になった。遊びに来ていた孫も成長し、今日は初めての自分のスマホを見せに来てくれた。'),
          'ねえ、スマホを持つときの約束を家で決めたんだ。一緒に使ってみてくれる？',
          innerLine(familyMemory),
        ],
        prompt: '今日は孫と、どんな使い方を確かめる？',
        choices: event.choices?.map(choice => choice.id === 'safety' ? {
          ...choice, label: '急な連絡を受けたときの確かめ方', result: [
            '自分が経験した連絡の話をしながら、急がされても一度止まり、普段使っている窓口から確かめる方法を一緒に確認した。',
            characterLine('困ったら一人で決めなくていいよ。おうちの人にも、私にも見せてね。', '自分'),
            '孫は「そのときは一緒に見てね」とうなずいた。連絡の仕方も、二人で確かめた。',
          ],
        } : choice.id === 'fun' ? grandchildPhotoChoice : choice),
      };
    }
    default: return {};
  }
}

const connectedEvents = new Set([
  'story.later.training', homeId, loanId, 'story.later.parents', 'story.later.retire', 'story.later.week',
  'story.later.partner-time', 'story.later.grandchild', 'story.later.refund-aftermath',
  'story.later.child-game', 'story.later.nephew-game', 'story.later.refund-call',
]);

/** Resolve context when the scene opens, including choices made after this catalog was built. */
export function bindLaterHistory(events: readonly StoryEventDef[], life: LifeState, moneyYen?: () => number): StoryEventDef[] {
  return events.map(event => !connectedEvents.has(event.id) ? event : {
    ...event,
    get title() { return liveFields(event, life, moneyYen).title ?? event.title; },
    get speaker() { return liveFields(event, life, moneyYen).speaker ?? event.speaker; },
    get intro() { return liveFields(event, life, moneyYen).intro ?? event.intro; },
    get prompt() { return liveFields(event, life, moneyYen).prompt ?? event.prompt; },
    get choices() { return liveFields(event, life, moneyYen).choices ?? event.choices; },
  });
}
