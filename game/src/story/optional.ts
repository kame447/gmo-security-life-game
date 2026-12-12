import type { StoryChoiceDef, StoryEventDef } from './score';
import type { HighSchoolRoute } from './experience/hs-career';
import { juniorHighEventArea, type JuniorHighGrade } from './jh-classrooms';
import { JH_FATHER_BIKE } from './experience/jh-father';
import { innerLine, narrationLine } from '../events/dialog';

export interface OptionalStoryEvent {
  readonly stageIds: readonly string[];
  readonly areaId: string;
  readonly eventKey: string;
  readonly event: StoryEventDef;
}

const choice = (id: string, label: string, result: string, memory: string, score: StoryChoiceDef['score']): StoryChoiceDef =>
  ({ id, label, result: [narrationLine(result)], memory, score });

function studyChoice(entry: StoryChoiceDef, reason: string): StoryChoiceDef {
  return { ...entry, effects: [{ kind: 'ability', ability: 'study', gain: 'small', reason }] };
}

function optional(stageIds: readonly string[], areaId: string, eventKey: string, id: string, title: string,
  speaker: string, intro: string, prompt: string, choices: StoryChoiceDef[]): OptionalStoryEvent {
  return { stageIds, areaId, eventKey, event: {
    id, title, category: 'daily', speaker, trigger: { eventKey: id }, intro: [intro], prompt,
    choices: [...choices, { id: 'skip', label: '今回は見送る', result: [innerLine('今回は自分の予定を優先しよう。')] }],
  } };
}

/** 内容・得点は承認前の試作。話しかけたときだけ発生し、必須イベントと節目の条件には使わない。 */
export const OPTIONAL_STORY_EVENTS: readonly OptionalStoryEvent[] = [
  JH_FATHER_BIKE,
  optional(['junior-high'], 'school-classroom-interior', 'school.teacher', 'story.optional.jh.study', '放課後の質問', '先生',
    '午前と午後では影の向きが変わるんだ。光と影の関係を一緒に確かめてみようか。', 'どう復習する？', [
      studyChoice(choice('ask', '影の向きが変わった理由を先生に聞く', '窓のそばで光の向きと影を見比べ、影は光が来る方と反対に伸びると分かった。', '中学の放課後、先生に質問する習慣ができた。', { growth: 1 }),
        '理科の観察を先生と振り返った'),
      studyChoice(choice('review', '観察ノートの絵を見比べ、疑問をまとめる', '午前と午後の絵に太陽の位置を書き足すと、光の来る向きと影の関係が見えてきた。', '中学で、ノートに疑問を整理する方法を覚えた。', { growth: 1 }),
        '理科の観察をノートで復習した'),
    ]),
  optional(['junior-high'], 'school-classroom-interior', 'school.classmate', 'story.optional.jh.lunch', '友達との昼休み', 'アオイ',
    '今、少し話せる？ 最近はまっていることを聞かせてよ。', '何を話そう？', [
      ...[
        choice('listen', '友達の好きなことを聞く', '知らなかった趣味の話で盛り上がった。明日も話す約束をした。', '中学の昼休みに、友達の好きなことを知った。', { ties: 1 }),
        choice('share', '自分の好きなことを紹介する', '少し緊張したけれど、同じものが好きだと分かってうれしくなった。', '中学で自分の趣味を話し、気の合う友達ができた。', { ties: 1 }),
      ].map((option): StoryChoiceDef => ({ ...option, effects: [
        { kind: 'relationship', personId: 'school.junior-high.classmate', gain: 'medium', reason: '昼休みにアオイと趣味の話をした' },
      ] })),
    ]),
  optional(['high-school'], 'high-school-interior', 'school.high.teacher', 'story.optional.hs.study', '試験前の学習計画', '高校の先生',
    '数学の文章題は、図にすると式を立てやすくなるよ。一緒に練習してみようか。', 'どう準備する？', [
      studyChoice(choice('plan', '問題文の分かっている数字を図に書き込む', '聞かれている量を図の空欄にして、他の数との関係から式を立てられた。', '高校で、苦手なことを小さく分けて取り組んだ。', { growth: 1 }),
        '文章題を図にして練習した'),
      studyChoice(choice('group', '友達と、どの数字を式に使うか説明し合う', '友達に説明しているうちに、式に使わない数字を見分けられるようになった。', '高校の試験前、友達と教え合って勉強した。', { growth: 1, ties: 1 }),
        '文章題を友達と解き直した'),
    ]),
  optional(['high-school'], 'high-school-interior', 'school.high.friend', 'story.optional.hs.lunch', '高校の昼休み', '高校のクラスメイト',
    '授業ばかりだと疲れるね。少しだけ、のんびり話そう。', 'どんな時間にする？', [
      choice('hobby', '最近読んだ本や好きな音楽を話す', 'お互いのおすすめをメモした。帰り道の楽しみが一つ増えた。', '高校の友達と、おすすめの本や音楽を教え合った。', { ties: 1 }),
      choice('future', '将来やってみたいことを話す', 'まだ決まっていないことも、話してみると少し整理できた。', '高校の昼休み、友達と将来のことを話した。', { ties: 1, growth: 1 }),
    ]),
  optional(['high-school'], 'high-school-gym-interior', 'school.high.club', 'story.optional.hs.activity', '放課後の活動', '部活の友達',
    '今日は短い発表会を開くんだ。できそうな形で手伝ってくれる？', '何を担当する？', [
      choice('present', '好きなことを短く発表する', '伝える順番を考えて準備した。みんなの質問で、新しい見方にも気づいた。', '高校の放課後、好きなことをみんなの前で発表した。', { growth: 1 }),
      choice('support', '準備や片づけを仲間と進める', '役割を分けると、準備が早く終わった。裏方の仕事にも達成感があった。', '高校で、仲間と協力して発表会を支えた。', { ties: 1 }),
    ]),
  optional(['university'], 'university-interior', 'school.university.teacher', 'story.optional.univ.question', '講義のあとの疑問', 'ゼミの先生',
    '講義で気になったことを、自分の問いにしてみよう。正解が一つとは限らないよ。', 'どこから調べる？', [
      choice('compare', '複数の資料を比べてみる', '同じ話題でも、資料によって見方が違うと分かった。出典も記録した。', '大学で、複数の資料を比べながら自分の問いを深めた。', { growth: 1 }),
      choice('discuss', '先生や友達に自分の考えを話す', '別の立場の意見を聞くと、見落としていた点が見えてきた。', '大学で、先生や仲間との対話から考えを広げた。', { growth: 1, ties: 1 }),
    ]),
  optional(['university'], 'university-seminar-interior', 'school.university.friend', 'story.optional.univ.project', 'ゼミの共同発表', 'ゼミの友達',
    '共同発表の役割を相談しているところだよ。得意なことを持ち寄ろう。', 'どの役割を引き受ける？', [
      choice('research', '資料を調べ、根拠を整理する', '出典を付けたメモが、発表を組み立てる土台になった。', '大学の共同発表で、資料と根拠を整理する役割を担った。', { growth: 1 }),
      choice('coordinate', 'メンバーの意見を聞いて構成をまとめる', '一人ずつ話す時間をつくると、全員の得意なことを生かせた。', '大学の共同発表で、仲間の意見をまとめた。', { ties: 1, growth: 1 }),
    ]),
  optional(['university'], 'university-lounge-interior', 'school.university.circle', 'story.optional.univ.circle', 'サークルの空き時間', 'サークルの友達',
    '今日は授業の合間に、次の活動の準備をしているよ。無理のない範囲で参加してね。', '何をして過ごす？', [
      choice('welcome', '初めて来た人と話す', '活動のことを紹介しながら話すと、新しい友達ができた。', '大学のサークルで、新しい仲間を迎えた。', { ties: 1 }),
      choice('prepare', 'みんなの使う道具を整える', '片づけながら使い方も覚えた。次の活動が少し楽しみになった。', '大学のサークルで、活動の準備を仲間と進めた。', { growth: 1 }),
    ]),
  optional(['junior-high', 'high-school', 'university'], 'shop-bookstore-interior', 'optional.bookstore.friend', 'story.optional.bookshare', '本屋でおすすめ交換', '本を探す友達',
    '気に入った本ってある？ 買わなくても、おすすめを話すだけで楽しいよ。', 'どんな話をする？', [
      choice('recommend', '好きな一冊の魅力を伝える', 'どこが好きかを言葉にすると、自分でも新しい魅力に気づいた。', '本屋で友達に、好きな本の魅力を伝えた。', { ties: 1 }),
      choice('explore', '普段読まない分野の話を聞く', '新しい分野に興味がわいた。次に調べたいことをメモした。', '本屋での会話から、知らなかった分野に興味を持った。', { growth: 1 }),
    ]),
  optional(['work'], 'office-interior', 'office.colleague', 'story.optional.work.break', '同僚との休憩', '同僚',
    '少し休憩しよう。最近、仕事で気になっていることはある？', '何を話そう？', [
      choice('ask', '困っていることを相談する', '早めに相談すると、別の進め方を一緒に考えてもらえた。', '仕事で困ったとき、同僚に相談することを覚えた。', { ties: 1, growth: 1 }),
      choice('listen', '同僚の近況を聞く', '何気ない会話で、お互いに声をかけやすくなった。', '同僚との休憩時間に、気軽に話せる関係を築いた。', { ties: 1 }),
    ]),
  optional(['work'], 'office-interior', 'office.mentor', 'story.optional.work.learning', '先輩と仕事を振り返る', '先輩',
    '忙しい日でも、一度立ち止まる時間をつくろう。今日うまくいったことは何かな？', '何を振り返る？', [
      choice('small', 'うまくいった手順をメモする', '次も使えるように短くまとめると、自分なりの工夫が見えてきた。', '仕事の工夫をメモし、次に生かせるようにした。', { growth: 1 }),
      choice('thanks', '助けてくれた人にお礼を伝える', '具体的にお礼を伝えると、次も協力しようと言ってもらえた。', '仕事を支えてくれた人へ、感謝を伝えた。', { ties: 1 }),
    ]),
  optional(['later'], 'shop-cafe-interior', 'optional.cafe.friend', 'story.optional.later.cafe', 'カフェで近況を話す', 'カフェの友達',
    '久しぶり。最近はどんなふうに過ごしている？ ゆっくり話そうよ。', 'どんな話をする？', [
      choice('memories', '昔の思い出を話す', '同じ出来事でも、覚えていることが少し違って面白かった。', '長く付き合った友達と、カフェで思い出を語り合った。', { ties: 1 }),
      choice('plans', 'これからやってみたいことを話す', '小さな楽しみを一緒に考えた。また会う約束もできた。', '友達と、これからの暮らしの楽しみを考えた。', { ties: 1, growth: 1 }),
    ]),

  // 2026-12-06 試遊の指摘（中学以降は日常の選択が少ない・自由時間にすることがない・お金の使い道がない）を受けた追加。
  // 稼ぐ（アルバイト・手伝い）と使う（遊び・学び・贈り物）を年代ごとに置く。金額・得点は試作。
  optional(['junior-high'], 'town-main', 'neighborhood.grandma', 'story.optional.jh.grandma', '近所のおばあさんの荷物', '近所のおばあさん',
    'あら、ちょうどよかった。お米を買ったら重くてねえ。家まで運ぶのを手伝ってくれる？', 'どうする？', [
      choice('carry', '家まで荷物を運ぶ', '玄関まで運ぶと「助かったよ」とお駄賃をくれた（+500円）。', '中学のころ、近所のおばあさんの荷物を運んだ。', { ties: 1, moneyYen: 500 }),
      choice('call', 'おばあさんの家族に電話するよう勧める', '一緒に家族へ連絡し、迎えが来るまで話し相手になった。', '中学のころ、困っていた近所の人の家族に連絡を手伝った。', { ties: 1 }),
    ]),
  optional(['junior-high'], 'shop-candy-interior', 'customer.candy.snack', 'story.optional.jh.snack', '駄菓子屋の寄り道', '駄菓子を選ぶ子',
    'ねえ、みんなで分けられるお菓子を探してるんだ。一緒に選ばない？', 'どうする？', [
      choice('share', 'みんなで分ける駄菓子を買う（300円）', '袋いっぱいの駄菓子を公園で分けた。くじ付きのガムで大当たりが出て大笑いした。', '中学の放課後、友達と駄菓子を分け合った。', { ties: 1, moneyYen: -300 }),
      choice('hide', '公園でかくれんぼをしようと誘う', '日が暮れるまで遊んだ。久しぶりに思いきり走った。', '中学の放課後、公園でかくれんぼをした。', { ties: 1 }),
    ]),
  optional(['high-school'], 'shop-konbini-interior', 'customer.konbini.after-school', 'story.optional.hs.hangout', '放課後の寄り道', '同じ高校の生徒',
    '時間が合うなら、みんなでどこか寄っていかない？', 'どう過ごす？', [
      choice('karaoke', 'みんなでカラオケに行く（1,500円）', '歌が苦手な友達も最後はマイクを持った。帰り道もずっと笑っていた。', '高校の放課後、友達とカラオケで盛り上がった。', { ties: 2, moneyYen: -1_500 }),
      choice('library', '図書館で一緒に宿題を片づける', '分からないところを教え合い、早めに帰れた。', '高校の放課後、友達と図書館で宿題をした。', { ties: 1, growth: 1 }),
    ]),
  optional(['high-school'], 'shop-candy-interior', 'customer.candy.snack', 'story.optional.hs.shift', '駄菓子屋の店番', '駄菓子を選ぶ子',
    '店長さん、週末だけ店番を手伝ってくれる人を探してるんだって。聞いてみる？', 'どうする？', [
      choice('work', '週末の店番を引き受ける（バイト代 5,000円）', '小さい子にお釣りを渡し、在庫も数えた。週末の終わりにバイト代を受け取った（+5,000円）。', '高校の週末、駄菓子屋で店番のアルバイトをした。', { growth: 1, moneyYen: 5_000 }),
    ]),
  // 一人暮らしの初期費用（最大15万円）に向けて、高校のうちに貯められる収入。
  optional(['high-school'], 'shop-bakery-interior', 'customer.bakery.bread', 'story.optional.hs.summer-job', '夏休みの短期アルバイト', 'パン屋の常連さん',
    '店長さんが、夏休みの間だけ朝の仕込みと店番をしてくれる高校生を探しているんだって。紹介しようか？', 'どうする？', [
      choice('work', '夏休みの間、毎朝働く（バイト代 60,000円）', '早起きは大変だったけれど、最後まで続けた。夏休みの終わりにバイト代を受け取った（+60,000円）。', '高校の夏休みに、パン屋で短期のアルバイトをした。', { growth: 1, moneyYen: 60_000 }),
      choice('part', '週に2日だけ働く（バイト代 20,000円）', '学校の予定や自分の時間と両立しながら働いた（+20,000円）。', '高校の夏休みに、パン屋で週2日のアルバイトをした。', { moneyYen: 20_000 }),
    ]),
  optional(['university'], 'town-neighbor', 'neighbor.friend', 'story.optional.univ.moving', '引っ越しの手伝い', '町の人',
    '引っ越しの荷物運びで人手が足りなくてね。日払いのアルバイトをしてみない？', 'どうする？', [
      choice('work', '一日だけ手伝う（日払い 15,000円）', '段ボールを運び続けてくたくたになった。日払いでバイト代を受け取った（+15,000円）。', '大学のころ、引っ越しの日払いアルバイトをした。', { growth: 1, moneyYen: 15_000 }),
    ]),
  optional(['university'], 'shop-cafe-interior', 'optional.cafe.friend', 'story.optional.univ.trip', '友達との旅行の計画', 'カフェの友達',
    '長い休みに、みんなで旅行に行かない？ 予算に合わせて行き先を決めよう。', 'どうする？', [
      choice('travel', '二泊の旅行に行く（40,000円）', '知らない町を歩き回り、夜遅くまで語り合った。一生の思い出になった。', '大学の長い休みに、友達と旅行に出かけた。', { ties: 2, growth: 1, moneyYen: -40_000 }),
      choice('daytrip', '近場の日帰りにする（8,000円）', '電車で隣の県まで行き、名物を食べて帰ってきた。', '大学のころ、友達と日帰り旅行に出かけた。', { ties: 1, moneyYen: -8_000 }),
    ]),
  optional(['work'], 'shop-cafe-interior', 'customer.cafe.reader', 'story.optional.work.course', '資格の勉強', '読書中の客',
    '読書をしていると、新しいことを学びたくなるのよ。仕事に役立つ勉強を始めてみるのもいいかもしれないね。', 'どうする？', [
      choice('course', '仕事に役立つ講座に申し込む（50,000円）', '週末の講座に通い、資格を取った。任される仕事の幅が広がった。', '社会人になってから、講座に通って資格を取った。', { growth: 2, moneyYen: -50_000 }),
      choice('library', '図書館の本で少しずつ学ぶ', 'お金はかからないけれど、続けるのは大変だった。少しずつ身についた。', '社会人になってから、図書館の本で学び直した。', { growth: 1 }),
    ]),
  optional(['work'], 'shop-greengrocer-interior', 'customer.greengrocer.dinner', 'story.optional.work.parents-gift', '親への差し入れ', '買い物中の人',
    '今日は良い果物が入ってるって。ご家族に持っていったら喜ばれるんじゃない？', 'どうする？', [
      choice('gift', '旬の果物を買って実家に届ける（3,000円）', '「働き始めて立派になったね」と母がうれしそうに笑った。', '社会人になってから、実家に果物を届けた。', { ties: 2, moneyYen: -3_000 }),
      choice('call', '今日は電話で近況を伝える', '短い電話でも、元気な声を聞けて安心した。', '社会人になってから、親に電話で近況を伝えた。', { ties: 1 }),
    ]),
  optional(['later'], 'shop-pharmacy-interior', 'customer.pharmacy.care', 'story.optional.later.health', 'これからの健康', '日用品を選ぶ人',
    'この年になると体が資本だね。近くのジムで、シニア向けの教室を始めたんだって。', 'どうする？', [
      choice('gym', '体操教室に通う（30,000円）', '週に一度通ううちに、階段で息が切れなくなった。教室の仲間もできた。', '中年を過ぎてから、体操教室に通って体を整えた。', { growth: 1, ties: 1, moneyYen: -30_000 }),
      choice('walk', '毎朝の散歩から始める', '朝の町を歩く習慣ができた。顔なじみの人とあいさつするようになった。', '中年を過ぎてから、毎朝の散歩を続けた。', { growth: 1 }),
    ]),
  optional(['later'], 'town-main', 'neighborhood.grandma', 'story.optional.later.watch', '地域の見守り', '近所の人',
    '子どもたちの登下校を見守る人を探しているんだけど、手伝ってもらえないかしら。', 'どうする？', [
      choice('join', '週に一度、見守りに立つ', '「おはようございます」と子どもたちが声をかけてくれるようになった。', '地域の見守り活動で、子どもたちの登下校を支えた。', { ties: 2 }),
    ]),
];

export function availableOptionalEvent(stageId: string, areaId: string, eventKey: string, choices: Readonly<Record<string, string>>,
  route: HighSchoolRoute = 'university', juniorGrade: JuniorHighGrade = 1): OptionalStoryEvent | undefined {
  const destination = (item: OptionalStoryEvent) => stageId === 'junior-high' ? juniorHighEventArea(item.areaId, juniorGrade) : item.areaId;
  const item = OPTIONAL_STORY_EVENTS.find(item => item.stageIds.includes(stageId) &&
    (destination(item) === areaId || `neighbor-${destination(item)}` === areaId) && item.eventKey === eventKey &&
    // The post-school save stage is shared; only actual university students should record university-specific memories.
    (route === 'university' || !item.event.id.startsWith('story.optional.univ.')) &&
    !Object.hasOwn(choices, item.event.id));
  if (!item) return;
  const resolved = destination(item);
  return item.areaId === resolved ? item : { ...item, areaId: resolved };
}

export const isOptionalEvent = (id: string): boolean => OPTIONAL_STORY_EVENTS.some(item => item.event.id === id);
