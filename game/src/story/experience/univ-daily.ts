import { characterLine, narrationLine } from '../../events/dialog';
import type { StoryEventDef } from '../score';
import type { ExperienceScene } from './scene';
import type { PostSchoolRoute } from './univ-career';

export const UNIV_DAILY = {
  living: 'story.univ.living',
  entrance: 'story.univ.entrance',
  cafeHiring: 'story.univ.part-time.hiring',
  cafeOrder: 'story.univ.part-time.order',
  partTime: 'story.univ.part-time',
  researchStart: 'story.univ.research-start',
  thesis: 'story.univ.thesis',
  confession: 'story.univ.confession',
} as const;

export const UNIV_CAFE_AREA = 'neighbor-shop-cafe-interior';
export const UNIV_CAFE_MASTER = 'town.neighbor.cafe-master';
export const UNIV_CAFE_CUSTOMER_KEY = 'univ.cafe.aoi';
export const UNIV_CAFE_COUNTER_KEY = 'shopping.cafe.clerk';
export const UNIV_RESEARCH_FLOW_FLAG = 'univ.research.flow-enabled';
const aoi = 'school.junior-high.classmate';
const home = 'family.mother';

function event(def: Omit<StoryEventDef, 'trigger' | 'category'>): StoryEventDef {
  return { ...def, trigger: { eventKey: def.id }, category: 'daily' };
}

const movingByRoute: Record<PostSchoolRoute, { id: string; memory: string }> = {
  university: { id: 'alone', memory: '大学で一人暮らしを始め、自分で暮らす大変さを知った。' },
  vocational: { id: 'move-for-school', memory: '専門学校に通うため、隣町で一人暮らしを始めた。' },
  employment: { id: 'move-for-work', memory: '就職を機に、隣町で一人暮らしを始めた。' },
};

export const UNIV_LIVING: ExperienceScene = {
  trigger: { type: 'interact', eventKey: 'home.mother', areaIds: ['home-family-interior'] },
  event: event({
    id: UNIV_DAILY.living, title: 'これから住むところ', speaker: '母', showWallet: true,
    intro: [
      '通う先は隣町だね。部屋を借りるか、ここから通うか、一緒に見積もりを見てみよう。',
      '部屋の初期費用は入居手続き10万円と引っ越し5万円。高校のアルバイトで貯めた分など、手持ちから出せる分をお願い。足りない分は私が払うよ。',
      '毎月は、部屋なら家賃と光熱費で約55,000円を自分で払う目安。実家なら家の費用は私が払うから、定期代の約6,000円をお願いね。',
    ],
    prompt: 'どこから通う？',
    choices: [
      {
        ...movingByRoute.university, label: '隣町に住む（手持ちから最大150,000円）',
        result: ['隣町の部屋を借りた。初期費用は出せる分を自分で払い、足りない分を母が払った。', '母と月の支出を書き出して、家賃の支払日をカレンダーに入れた。',
          '新生活に向けて用意したこもれびカードは、日用品の支払いに使う予定だ。引落日と利用明細の見方も確認した。'],
        score: { growth: 2, moneyYen: -150_000 }, payUpToBalance: true,
        effects: [
          { kind: 'ability', ability: 'living', gain: 'medium', reason: '初期費用と月々の支出を分けて見積もった' },
          { kind: 'relationship', personId: home, gain: 'small', reason: '引っ越しの費用を母と相談した' },
        ],
      },
      {
        id: 'home', label: '実家から通う（切替時の支払い0円）',
        result: ['実家から電車で通う。母と支払いの分担を確認して、朝に乗る電車を決めた。',
          '新生活に向けて用意したこもれびカードは、日用品の支払いに使う予定だ。引落日と利用明細の見方も確認した。'],
        score: { ties: 1 },
        effects: [
          { kind: 'ability', ability: 'living', gain: 'small', reason: '定期代を含めた通い方を決めた' },
          { kind: 'relationship', personId: home, gain: 'small', reason: '家の費用の分担を母と相談した' },
        ],
      },
    ],
  }),
};

export function univLivingUsesNeighborHome(choiceId: string | undefined): boolean {
  return Object.values(movingByRoute).some(choice => choice.id === choiceId);
}

export function univLivingEvent(route: PostSchoolRoute): StoryEventDef {
  const living = UNIV_LIVING.event;
  return {
    ...living,
    choices: living.choices?.map(choice => choice.id === movingByRoute.university.id ? { ...choice, ...movingByRoute[route] } : choice),
  };
}

type EventCopy = Pick<StoryEventDef, 'title' | 'speaker' | 'intro' | 'prompt' | 'choices'>;

const universityEntrance: EventCopy = {
  title: '大学の新生活', speaker: '進路の先輩',
  intro: ['初めての講義はどうだった？ これからは授業のほかにも、サークルや友達との勉強会があるよ。気になることから始めてみたら？',
    '講義で気になったことを調べるときは、図書室や共用PC室も使えるよ。まずは今日の資料を整理してみよう。',
    narrationLine('同じ大学に進んだハルとアオイが、講義の終わった教室の近くで待っていた。')],
  prompt: '授業のあと、何をしてみる？',
  choices: [
    {
      id: 'circle', label: 'ハルとサークルの見学に行く',
      result: ['中学からの友人ハルと、サークルを見学した。二人で仲間に混ざり、次の活動で来た人に渡す案内を折った。'],
      score: { ties: 2 },
      effects: [{ kind: 'relationship', personId: 'town.park.friend', gain: 'small', reason: 'ハルとサークルの準備を手伝った' }],
      memory: '大学のサークルで、友達と過ごす時間を楽しんだ。',
    },
    {
      id: 'study', label: 'アオイと講義のノートを見せ合う',
      result: ['気になった箇所が違ったので、二人でそれぞれ調べることにした。次の講義で質問を持ち寄ろう。'],
      score: { growth: 2 },
      effects: [{ kind: 'ability', ability: 'study', gain: 'small', reason: '講義から調べたい問いを見つけた' }],
    },
  ],
};

const vocationalEntrance: EventCopy = {
  title: '初めての実習　町の案内マップ作り', speaker: '実習の先生',
  intro: [
    '今日の実習は、駅に置く「町の案内マップ」作りだよ。初めてこの町に来た人が、迷わずに歩けるかどうかが大事なんだ。',
    narrationLine('最初の案内マップを作り、アオイに駅から歩いてもらった。目印が足りず、曲がり角で迷ったようだ。'),
    '実際に使ってもらうと、直すところが見えてくるね。アオイさんの感想をもとに、案内を見直してみよう。',
  ],
  prompt: 'マップをどう作る？',
  choices: [
    {
      id: 'draw', label: 'アオイが迷った曲がり角に、目印の絵を描き足す',
      result: ['アオイが迷った交差点に、角のパン屋の絵を描き足した。', 'もう一度歩いてもらうと、今度は迷わずに着けた。'],
      score: { ties: 1, growth: 1 },
      effects: [
        { kind: 'ability', ability: 'creativity', gain: 'medium', reason: '実際に使う人の意見を案内図に反映した' },
        { kind: 'relationship', personId: aoi, gain: 'small', reason: '実習の案内図を一緒に試した' },
      ],
      memory: '専門学校の実習で、アオイと案内図を試して直した。',
    },
    {
      id: 'directions', label: '駅からの道順を、目印ごとに番号を振って書く',
      result: ['「①改札を出て正面の階段を下りる」のように、番号を振って道順を書いた。', '最初の目印でアオイが迷ったので、どの改札か分かるように書き直した。'],
      score: { growth: 2 },
      effects: [{ kind: 'ability', ability: 'living', gain: 'medium', reason: '実習で使う人に伝わる手順を用意した' }],
      memory: '専門学校の実習で、初めての人がたどれる案内を書いた。',
    },
  ],
};

const employmentEntrance: EventCopy = {
  title: '店舗の仕事を覚える研修', speaker: '職場の先輩',
  intro: ['初出勤おめでとう。ここは、採用された店を運営する会社の本部だよ。まずはここで研修をしてから、店で接客や売り場の仕事を覚えていこう。',
    '今日は店舗へ渡す備品の手配を練習しよう。店から来たメモには、受け取り希望日と品目が書いてある。あとの担当者も分かるように記録して渡そう。'],
  prompt: '引継ぎメモをどう整える？',
  choices: [
    {
      id: 'read-together', label: '先輩と依頼を読み合わせ、受け取り日を先頭に書く',
      result: ['先輩がメモを受け取って、受け取り日と品目を指さして確認した。先に日付があるので次の担当も予定を組める。',
        '本部での研修の後は店舗でも先輩に教わり、接客と売り場の仕事を覚えた。最初の給料日になり、働いた分の18万円を受け取った。'],
      score: { moneyYen: 180_000, ties: 1 },
      effects: [
        { kind: 'ability', ability: 'communication', gain: 'medium', reason: '先輩と依頼を確認して引継ぎメモを渡した' },
        { kind: 'relationship', personId: 'work.office.mentor', gain: 'small', reason: '初めての引継ぎを先輩と進めた' },
      ],
      memory: '最初に任された仕事を、先輩と読み合わせて引き継いだ。',
    },
    {
      id: 'checklist', label: '品目を受け取り順に並べ、後から動く人に渡す',
      result: ['先輩がメモを受け取った。受け取り場所も書いておくと、次の担当が迷わず動けそうだ。',
        '本部での研修の後は店舗でも先輩に教わり、接客と売り場の仕事を覚えた。最初の給料日になり、働いた分の18万円を受け取った。'],
      score: { moneyYen: 180_000, growth: 1 },
      effects: [{ kind: 'ability', ability: 'living', gain: 'medium', reason: '受け取る物と場所を分かる順に整理した' }],
      memory: '最初に任された仕事で、次の人が動ける引継ぎメモを渡した。',
    },
  ],
};

const entrances: Record<PostSchoolRoute, EventCopy> = {
  university: universityEntrance, vocational: vocationalEntrance, employment: employmentEntrance,
};

export function univEntrance(route: PostSchoolRoute): StoryEventDef {
  return event({ ...entrances[route], id: UNIV_DAILY.entrance });
}

export const UNIV_CAFE_HIRING: ExperienceScene = {
  trigger: { type: 'interact', eventKey: UNIV_CAFE_COUNTER_KEY, areaIds: [UNIV_CAFE_AREA] },
  event: event({
    id: UNIV_DAILY.cafeHiring, title: 'カフェのアルバイトに応募する', speaker: 'カフェのマスター',
    intro: [narrationLine('学校での生活にも慣れたころ。募集を見て、隣町のカフェへ相談に来た。授業の時間割をマスターと確かめる。'),
      '授業のあとに、短い時間から働けそうだね。研修中も給料は出るよ。時給や勤務時間、休みの取り方を、この書面で一緒に確認しよう。',
      '条件が合えば、今日からお願いしたいな。最初は私がついて、注文を聞いて伝えるところから教えるよ。'],
    prompt: '始める前に、何を確かめる？',
    choices: [
      { id: 'schedule', label: '授業や試験の日のシフト変更を相談する',
        result: [characterLine('試験の日程は早めに教えてね。学業の予定を先に決めて、無理のないシフトを組もう。'),
          narrationLine('勤務条件を確認して採用が決まり、有給の研修を始めた。注文の書き方を教わり、アオイの席へ向かう。')] },
      { id: 'training', label: '最初に教わる仕事と、困ったときの相談先を聞く',
        result: [characterLine('注文を聞く、私に伝える、片付ける、の順に覚えよう。分からないときはその場で私を呼んでね。'),
          narrationLine('勤務条件を確認して採用が決まり、有給の研修を始めた。注文の書き方を教わり、アオイの席へ向かう。')] },
    ],
  }),
};

export const UNIV_CAFE_ORDER: ExperienceScene = {
  trigger: { type: 'interact', eventKey: UNIV_CAFE_CUSTOMER_KEY, areaIds: [UNIV_CAFE_AREA] },
  event: event({
    id: UNIV_DAILY.cafeOrder, title: 'カフェで注文を聞く', speaker: 'アオイ',
    intro: [narrationLine('マスターと勤務条件を確認し、研修で注文の聞き方を教わった。教えてもらった注文票を持って、アオイの席に来た。'),
      '今日からここで働くんだね。じゃあ、私の注文をお願い。温かい紅茶を一つください。'],
    prompt: '注文票に何を書く？',
    choices: [
      {
        id: 'tea', label: '温かい紅茶 ×1',
        result: [characterLine('温かい紅茶を一つ、だね。カウンターのマスターに伝えてもらえる？')],
      },
      {
        id: 'iced', label: 'アイスティー ×1',
        result: [characterLine('ごめん、今日は温かい紅茶のほうだよ。注文票を直して、カウンターのマスターに伝えてもらえる？')],
      },
    ],
  }),
};

export function univCafeShift(route: PostSchoolRoute): ExperienceScene {
  const employed = route === 'employment';
  return {
    trigger: { type: 'interact', eventKey: UNIV_CAFE_COUNTER_KEY, areaIds: [UNIV_CAFE_AREA] },
    event: event({
      id: UNIV_DAILY.partTime, title: employed ? 'カフェの手伝い' : 'カフェのアルバイト', speaker: 'カフェのマスター',
      when: [{ kind: 'experienced', eventId: UNIV_DAILY.cafeOrder }],
      intro: ['注文票を持ってきてくれてありがとう。温かい紅茶を一つだね。こちらで用意して席へ届けるよ。',
        employed ? '助かったよ。よかったら、これからも空いている日に店を手伝ってみない？'
          : '初めての注文、落ち着いて聞けたね。採用のときに相談した授業の予定をもとに、これからのシフトを決めよう。仕事は引き続き一つずつ教えるよ。'],
      prompt: employed ? '手伝いの誘いにどう答える？' : 'これからどれくらい手伝う？',
      choices: [
        {
          id: employed ? 'help-often' : 'many', label: employed ? '店が忙しい日に手伝う' : '週5日入る',
          result: employed ? ['休みの日に店が忙しい時間を手伝った。仕事のある日は自分の時間も確保する。'] :
            ['授業後の短いシフトを中心に週5日入ることにした。最初はマスターに教わりながら、注文から片付けまでを覚えた。',
              'それから数か月、授業とアルバイトを続け、バイト代を20万円貯めた。授業がある日は、前の晩に持ち物を用意することにした。'],
          score: employed ? { growth: 1 } : { moneyYen: 200_000 },
          effects: [
            ...(route === 'university' ? [{ kind: 'flag' as const, flag: UNIV_RESEARCH_FLOW_FLAG }] : []),
            { kind: 'ability', ability: 'fitness', gain: 'small', reason: '店が立て込む時間に接客した' },
            { kind: 'relationship', personId: UNIV_CAFE_MASTER, gain: 'small', reason: 'カフェの接客を手伝った' },
          ],
          ...(employed ? { memory: 'マスターと役割を分けて、混み合う時間に店を手伝った。' } : {}),
        },
        {
          id: employed ? 'help-sometimes' : 'few', label: employed ? '空いた休日にときどき手伝う' : '週2日にして、授業や友達との時間を取る',
          result: employed ? ['空いた休日に顔を出して常連と話した。マスターから「自分の時間も大切に」と声をかけられた。'] :
            ['授業や友達との予定を確かめ、週2日入ることにした。最初はマスターに教わりながら、注文から片付けまでを覚えた。',
              'それから数か月、授業とアルバイトを続け、バイト代を8万円貯めた。常連とも顔なじみになり、アオイとも帰りに話す時間ができた。'],
          score: employed ? { ties: 1 } : { moneyYen: 80_000, ties: 1 },
          effects: [
            ...(route === 'university' ? [{ kind: 'flag' as const, flag: UNIV_RESEARCH_FLOW_FLAG }] : []),
            { kind: 'ability', ability: 'communication', gain: 'small', reason: '常連の注文を聞いて案内した' },
            { kind: 'relationship', personId: UNIV_CAFE_MASTER, gain: 'small', reason: 'カフェの接客を手伝った' },
          ],
          memory: employed ? 'カフェの接客を手伝い、常連と顔なじみになった。' : 'カフェのアルバイトで、常連さんと仲良くなった。',
        },
        ...(employed ? [{
          id: 'decline',
          label: '今の仕事を優先して、今回は見送る',
          result: ['分かったよ。今日は注文を伝えてくれて助かった。またお客さんとして寄ってね。'],
        }] : []),
      ],
    }),
  };
}

export const UNIV_RESEARCH_START: ExperienceScene = {
  trigger: { type: 'interact', eventKey: 'school.university.teacher', areaIds: ['university-interior'] },
  event: event({
    id: UNIV_DAILY.researchStart, title: 'ゼミで研究の問いを考える', speaker: '指導の先生',
    when: [{ kind: 'flag', flag: UNIV_RESEARCH_FLOW_FLAG }],
    intro: [narrationLine('授業とアルバイトを続け、学年が進んだ。専門の学びを深めるゼミが始まり、先生に調べたいことを相談する。'),
      '自分の専門の授業で気になったことから、長く調べてみたいテーマを一つ選ぼう。',
      '最初から答えを決めなくていいよ。資料の出どころと調べた条件を残して、あとから比べられるようにしよう。'],
    prompt: '研究の問いを、どう絞る？',
    choices: [
      { id: 'lecture', label: '講義のノートから、もっと知りたい疑問を一つ選ぶ',
        result: ['講義で気になった問いを先生と絞り、関連する資料を探し始めた。出典と調べた条件をノートに残すことにした。'] },
      { id: 'compare', label: '気になるテーマの資料を比べ、違いが生まれる理由を考える',
        result: ['同じテーマでも説明が異なる資料を先生と読み比べ、研究の問いを決めた。出典と調べた条件をノートに残すことにした。'] },
    ],
  }),
};

const finalProjects: Record<PostSchoolRoute, { title: string; lead: string; intro: string; deep: string; team: string; speaker: string; completed: string }> = {
  university: {
    title: '卒業論文', lead: 'ゼミで選んだ問いについて、資料を集め、先生と相談しながら調べてきた。卒業後の進路を決め、いよいよ論文の提出時期。集めた資料と原稿を持って先生に相談する。ゼミ室には、同じ時期に論文を仕上げているアオイもいる。',
    intro: '最初に残した出典や調べた条件のメモが役に立つね。資料どうしの違いと、そこから何が言えるのかを、読み手に伝わるようにまとめよう。',
    deep: '資料の出典や条件を確かめ、結論を裏付ける根拠を見直す', team: 'アオイとお互いの原稿を読み、分かりにくい箇所を伝え合う', speaker: '指導の先生',
    completed: '先生に最終稿を確認してもらい、卒業論文を提出した。区切りがついたのでアオイに連絡し、カフェで会う約束をした。',
  },
  vocational: {
    title: '卒業制作の展示', lead: '最初の実習から改良を重ねた町の案内マップが、卒業制作になった。卒業後の進路も決まり、実習室で展示前の確認をする。見に来てくれたアオイも、案内マップの前にいる。',
    intro: '卒業制作の案内マップを展示しよう。その前に、初めて見る人でも迷わず使えるか確かめておきたいね。',
    deep: '自分でマップのとおりに歩いて、分かりにくい所を直す', team: 'アオイにマップで歩いてもらい、迷った所を聞く', speaker: '実習の先生',
    completed: '先生に確認してもらい、完成したマップを展示した。区切りがついたのでアオイに連絡し、カフェで会う約束をした。',
  },
  employment: {
    title: '次の担当への引継ぎ', lead: '店舗で接客や売り場の仕事を数年続け、任されることが増えた。今度は運営会社の本部で受発注を担当する。異動前に本部の先輩と、店舗で使ってきた手順の引継ぎを確かめる。',
    intro: '最初に作った引継ぎメモ、よく使っているよ。次に使う人のために、もう少し見やすくしようか。',
    deep: '手順を読み直し、迷いやすい受け取り場所を図にする', team: '同僚とメモを見ながら、迷ったところを一緒に直す', speaker: '職場の先輩',
    completed: '先輩と手順を確かめ、次の人へ引継ぎメモを渡した。仕事の区切りにアオイへ連絡し、カフェで会う約束をした。',
  },
};

export function univFinalProject(route: PostSchoolRoute): StoryEventDef {
  const final = finalProjects[route];
  return event({
    id: UNIV_DAILY.thesis, title: final.title, speaker: final.speaker, intro: [narrationLine(final.lead), final.intro],
    prompt: 'どう仕上げる？',
    choices: [
      {
        id: route === 'university' ? 'deep' : route === 'vocational' ? 'test-drawing' : 'clarify-handoff', label: final.deep,
        result: [route === 'university' ? '資料の出典や調べた条件を確かめ、共通する点と違う点を整理した。どの根拠から結論を出したのか、分かるように書き直した。'
          : '実際に順番どおりに確かめて、分かりにくかった所を直した。', final.completed],
        score: { growth: 2 },
        ...(route === 'university' ? { memory: '卒業論文を、とことん調べて書き上げた。' } : {}),
        effects: [{ kind: 'ability', ability: route === 'university' ? 'study' : 'creativity', gain: 'small', reason: '読み手に伝わるように資料を見直した' }],
      },
      {
        id: route === 'university' ? 'team' : route === 'vocational' ? 'show-drawing' : 'share-handoff', label: final.team,
        result: ['ほかの人に見てもらうと、自分では分かりやすいと思っていた所でつまずいていた。もらった意見を取り入れて仕上げた。', final.completed],
        score: { growth: 1, ties: 1 },
        effects: [{ kind: 'ability', ability: 'communication', gain: 'small', reason: '相手の話を聞いて資料を直した' }],
      },
    ],
  });
}

export function univConfession(route: PostSchoolRoute): StoryEventDef {
  const opening = {
    university: '授業やアルバイトの合間に会ってきたアオイと、卒業前にカフェで待ち合わせた。',
    vocational: '実習の案内マップを一緒に試してくれたアオイと、専門学校の卒業前にカフェで待ち合わせた。',
    employment: '働き始めてからも休日に会ってきたアオイと、次の担当へ進む前にカフェで待ち合わせた。',
  }[route];
  return event({
    id: UNIV_DAILY.confession, title: 'アオイとの約束', speaker: 'アオイ',
    intro: [narrationLine(opening),
      route === 'employment' ? '次の担当でも忙しくなりそうだね。これからも、二人で会う時間を作りたいな。……あのね、私たち、付き合ってみない？'
        : '卒業して生活が変わっても、二人で会う時間を作りたいな。……あのね、私たち、付き合ってみない？'],
    prompt: 'どう答える？',
    choices: [
      { id: 'date', label: '「うん、付き合おう」', result: ['アオイがほっとしたように笑った。帰り道、次に会う日を二人で決めた。'],
        score: { ties: 2 }, memory: 'アオイと、これからも会う約束をして付き合い始めた。' },
      { id: 'friends', label: '「今は、友達のままでいたい」', result: ['アオイは少し驚いて、それから「分かった。これからもよろしくね」と言った。'],
        score: { ties: 1 }, memory: 'アオイとは、これからも友達でいることにした。' },
    ],
  });
}
