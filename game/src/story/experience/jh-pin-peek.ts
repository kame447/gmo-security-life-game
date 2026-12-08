/**
 * 中学の休み時間：同級生が、席を離れた間に自分のスマホを勝手に開こうとする。
 * 選択肢は出さない。出来事の時点のスマホの暗証番号（なし・推測されやすい・推測されにくい）で結果が決まり、
 * 結果は既存の評価（safe / risky + damage）と共通の判定カードを通る。暗証番号の値はどこにも残さない。
 * 勝手に人の端末を開くのは、冗談では済まない行い。被害の側でも、取れる手立て（設定で変える・本人に話す・先生に相談する）を示す。
 */
import { characterLine, innerLine, narrationLine } from '../../events/dialog';
import type { ScreenPinStrength } from '../../phone/screen-pin';
import type { StoryEventDef } from '../score';
import type { ExperienceMail, ExperienceRegistration } from './registry';

export const JH_PIN_PEEK_ID = 'story.jh.pin-peek';
const CLASSMATE = '同級生';

const intro = [
  narrationLine('休み時間。少し席を離れて戻ると、同じクラスの子が、自分の机の上のスマホを手に取っていた。'),
  characterLine('ちょっと貸してよ。ロックなんて、すぐ開けられるって。', CLASSMATE),
  narrationLine('持ち主の自分に断らずに、画面を開こうとしている。'),
];

const helpLines = [
  innerLine('もし勝手に見られたら、まず本人に「やめて」とはっきり伝えよう。一人で抱えずに、先生に相談してもいい。'),
  innerLine('スマホの設定から、暗証番号を変えることもできる。'),
];

const event: StoryEventDef = {
  id: JH_PIN_PEEK_ID, title: '休み時間・同級生とスマホ', category: 'security', speaker: CLASSMATE,
  trigger: { eventKey: JH_PIN_PEEK_ID },
  intro,
  prompt: 'スマホのロックの状態',
  choices: [
    { id: 'none' satisfies ScreenPinStrength, label: 'ロックをかけていなかった', score: { judgment: 'risky', damage: true },
      result: [
        narrationLine('画面にロックはかかっていなかった。同級生はそのままトーク画面を開き、何人かで覗き込んでいる。'),
        characterLine('へえ、こんなやりとりしてるんだ。', CLASSMATE),
        innerLine('勝手に見られてしまった。見た人のしたことは、冗談では済まない。'),
        innerLine('ロックをかけていれば、すぐには開かれなかったかもしれない。'),
        ...helpLines,
      ],
      memory: 'ロックをかけていないスマホを、休み時間に同級生に勝手に開かれて、トークを見られた。' },
    { id: 'weak' satisfies ScreenPinStrength, label: '推測されやすい暗証番号だった', score: { judgment: 'risky', damage: true },
      result: [
        narrationLine('同級生は思いついた数字を、二、三回試した。すると、あっさりロックが外れた。'),
        characterLine('あ、開いた。どれどれ。', CLASSMATE),
        narrationLine('何人かで、トーク画面を覗き込んでいる。'),
        innerLine('勝手に開いたほうが悪い。でも、すぐに思いつく番号は、近くにいる人に当てられてしまうことがある。'),
        ...helpLines,
      ],
      memory: '推測されやすい暗証番号のせいで、休み時間に同級生にスマホを勝手に開かれて、トークを見られた。' },
    { id: 'strong' satisfies ScreenPinStrength, label: '推測されにくい暗証番号だった', score: { judgment: 'safe' },
      result: [
        narrationLine('同級生は思いつく数字をいくつか試したが、ロックは外れなかった。'),
        characterLine('あれ、開かない……。', CLASSMATE),
        narrationLine('気づいた自分が声をかけると、同級生はスマホを机に戻した。'),
        innerLine('ふざけていても、勝手に人のスマホを開こうとするのはよくない。番号を当てられなかったから、中は見られずに済んだ。'),
        innerLine('あとで「勝手に触らないで」と伝えよう。気になるなら、先生に話してもいい。'),
      ],
      memory: '休み時間に同級生がスマホを開こうとしたが、暗証番号が当てられず、中は見られなかった。' },
  ],
};

/** 結果の振り返り。暗証番号の値は書かない。出来事のあと、中学のうちに届く。 */
function review(id: ScreenPinStrength, subject: string, body: string): ExperienceMail {
  return {
    id: `${JH_PIN_PEEK_ID}.review.${id}`, from: '担任の先生', subject, body,
    at: { stageId: 'junior-high', stepIds: [], anyStep: true, when: [{ kind: 'chose', eventId: JH_PIN_PEEK_ID, choiceId: id }] },
  };
}

const damaged = (reason: string) =>
  `休み時間に、スマホを勝手に開かれたと聞きました。${reason}人のスマホを勝手に開くのは、冗談でもしてはいけないことです。\n` +
  '見られて困っていることがあれば、いつでも相談してください。相手には、勝手に触らないよう、はっきり伝えましょう。\n' +
  'スマホの「設定」から、暗証番号を変えることもできます。';

export const JH_PIN_PEEK_REGISTRATION: ExperienceRegistration = {
  events: [event],
  mail: [
    review('none', 'スマホのことで困っていませんか', damaged('ロックがかかっていなかったそうですね。')),
    review('weak', 'スマホのことで困っていませんか', damaged('すぐに思いつく番号だったため、開かれてしまったそうですね。')),
    review('strong', '休み時間のスマホのこと', '休み時間に、同級生がスマホを開こうとしたと聞きました。ロックが外れなかったので、中は見られなかったそうですね。\n' +
      '人のスマホを勝手に開こうとするのは、冗談でもしてはいけないことです。気になることがあれば、いつでも相談してください。'),
  ],
};
