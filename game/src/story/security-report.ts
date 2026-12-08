/**
 * セキュリティの出来事の直後に出す「判定カード」の中身（試遊の指摘：結果が会話欄に出るだけで地味）。
 * 選んだ判断・被害・対処と重大度に、出来事ごとの「見抜くポイント」を添えて、毎回きちんと振り返れるようにする。
 * 文面は試作。DOM に依存しない。
 */
import { securitySeverity, type ChoiceScore, type SecuritySeverity, type StoryChoiceDef } from './score';
import type { LifeEventDef } from '../events/life-events';

export type SecurityVerdict = 'safe' | 'normal' | 'risky' | 'responded' | 'unresolved';

export interface SecurityReport {
  title: string;
  choice: string;
  verdict: SecurityVerdict;
  severity: SecuritySeverity;
  damage: boolean;
  lesson: string;
}

/** 出来事ごとの「見抜くポイント・次にすること」。載っていない出来事は一般的な文を出す。 */
const LESSONS: Readonly<Record<string, string>> = {
  'story.bike-purchase': '相場より極端に安い・会社の住所や電話が無い・支払いが銀行振込だけ、の店は偽サイトを疑う。店名で検索して評判を確かめよう。',
  'story.jh.memo-link-ranking': 'ランキング参加や対戦履歴など、サービスの初期設定と公開範囲を確かめよう。公開しなくても友達と遊べる。',
  'story.jh.first-account': 'パスワードの使い回しは、どこか1つが漏れると全部に入られる。サービスごとに別のパスワードにしよう。',
  'story.jh.app-permission': 'アプリの機能に関係ない権限（連絡先・位置情報など）は許可しない。必要になったときに設定から許可すればよい。',
  'story.jh.os-update': 'アップデートは見つかった弱点をふさぐもの。先延ばしにせず、充電できる時間に済ませよう。',
  'story.jh.pin-peek': '0000や1234のような、すぐ思いつく暗証番号は当てられやすい。設定から推測されにくい番号に変えよう。勝手に開かれたら、本人に伝え、先生にも相談する。',
  'story.hs.contact-spam': '自分の番号から迷惑SMSが出ているなら、アプリの権限を見直し、友達に知らせて被害を広げないようにする。',
  'story.hs.phone-hijack': '動きがおかしいスマホは、初期化と更新で元に戻す。放っておくと乗っ取りが続く。',
  'story.hs.sns-profile': '学校名・誕生日・ペットの名前は「秘密の質問」の答えにもなる。プロフィールには必要なことだけを書こう。',
  'story.hs.trip-photo': '人が写った写真は、載せる前に本人に確かめる。勝手に載せられたら、消してもらうよう頼もう。',
  'story.hs.leak-notice': '流出のお知らせが来たら、公式アプリや公式サイトから入り直してパスワードを変える。同じパスワードの他のサービスも変える。',
  'story.hs.photo': '写真の背景・制服・名札から、学校や家が分かってしまう。公開範囲を絞るか、写り込みを隠そう。',
  'story.hs.photo-followup': '知らない人からのしつこい連絡は、一人で抱えず家族や先生に相談する。返信せず、ブロックと通報を。',
  'story.univ.secret-question': '乗っ取られたアカウントは、公式の手続きで取り戻し、友達にも知らせる。放っておくとなりすましに使われる。',
  'story.univ.shared-pc': '共用パソコンでは、使い終わったら必ずログアウトし、ブラウザにパスワードを保存しない。',
  'story.univ.shared-pc-aftermath': '勝手に投稿されたら、すぐ消してパスワードを変え、全端末からログアウトさせる。',
  'story.univ.free-wifi': '鍵のない無料Wi-Fiや http:// のページで、IDやパスワードを入力しない。お金の手続きは自分の回線で、いつものアプリから。',
  'story.univ.captcha': '「ロボットでない確認」でキーの操作やコマンドの貼り付けを求めるのは偽物。ページを閉じよう。',
  'story.univ.pc-infected': '身代金を払っても戻る保証はない。詳しい人や窓口に相談し、日頃からバックアップを取っておく。',
  'story.univ.phishing': '差出人のアドレス、リンクの表示と行き先の違いを確かめる。カード番号や暗証番号は、メールのリンクから入力しない。',
  'story.univ.card-fraud': '身に覚えのない請求は、すぐカード会社の公式窓口に電話してカードを止める。待つほど被害が増える。',
  'story.univ.footprint': '一度ネットに出た写真は、何年たっても検索で見つかる。見つけたら、載せた人や運営に削除を頼もう。',
  'story.work.account-setup': '会社用と私用でパスワードを分け、会社の手順に沿って追加の認証を設定する。復旧するときの社内窓口も確認しておこう。',
  'story.work.account-sale': '給与口座の案内でも、通帳やキャッシュカードを相手へ送らない。メッセージの送り先ではなく、会社の正規の窓口で手続きを確かめよう。',
  'story.work.account-frozen': '口座の利用停止を確かめ、いつ誰に何を渡したかを記録と一緒に銀行や警察の窓口へ伝える。分からない点もそのまま相談しよう。',
  'story.work.account-takeover': '不正ログインの調査では、自分が分かっている操作や設定を早く担当者へ共有する。利用停止と調査、使い回した認証情報の変更を分担しよう。',
  'story.work.bank-fraud': '不正送金に気づいたら、すぐ銀行と警察に連絡する。早ければ一部が戻ることもある。',
  'story.work.usb': '拾ったUSBメモリは自分のパソコンに挿さない。中身を見ず、情報システムの担当に渡そう。',
  'story.work.invoice': '「振込先が変わった」というメールは、メールの返信ではなく、以前から知っている電話番号で相手に確かめる。',
  'story.work.invoice-aftermath': '送金に問題があれば、記録が全部そろう前でも先輩・上司・経理へ共有する。会社から銀行や警察への連絡と、経緯の確認を分担しよう。',
  'story.later.training': 'セキュリティ研修は、自分と会社を守る近道。手口は年々変わるので学び続けよう。',
  'story.later.child-game': '購入履歴を一緒に確認し、保護者の購入承認や端末に残したアカウント・カードを見直そう。',
  'story.later.nephew-game': 'カードを登録したままにしない。課金には保護者の承認が要る設定にしよう。',
  'story.later.refund-call': '「お金が戻る」と言ってATMへ行かせる電話は詐欺。ATMでお金が戻ることはない。家族や警察に相談を。',
  'story.later.refund-aftermath': '振り込んでしまったら、恥ずかしがらずにすぐ警察と銀行へ。口座を止めれば取り戻せることがある。',
};

const DEFAULT_LESSON = '差出人・アドレス・行き先・「急がせる言葉」をよく見て、迷ったら公式の窓口や身近な人に確かめよう。';

/** その選択の判定。判断があればそれを、被害のあとの対処ならその結果を使う。 */
export function securityVerdict(score: ChoiceScore): SecurityVerdict | undefined {
  if (score.judgment) return score.judgment;
  if (score.response === true) return 'responded';
  if (score.response === false) return 'unresolved';
  if (score.damage) return 'risky';
  return undefined;
}

/** セキュリティの出来事で判定のある選択肢なら、判定カードの中身を返す。 */
export function securityReport(event: LifeEventDef, choice: StoryChoiceDef): SecurityReport | undefined {
  if (event.category !== 'security') return undefined;
  const score = choice.score ?? {};
  const verdict = securityVerdict(score);
  if (!verdict) return undefined;
  return {
    title: event.title,
    choice: choice.label,
    verdict,
    severity: securitySeverity(event.id),
    damage: Boolean(score.damage),
    lesson: LESSONS[event.id] ?? DEFAULT_LESSON,
  };
}

export const VERDICT_LABELS: Readonly<Record<SecurityVerdict, string>> = {
  safe: '安全な判断', normal: 'ふつうの判断', risky: '危ない判断', responded: 'すぐに対処できた', unresolved: '対処が遅れた',
};
export const SEVERITY_LABELS: Readonly<Record<SecuritySeverity, string>> = { 1: '重大度：小', 2: '重大度：中', 3: '重大度：大' };
