import { characterLine } from '../../events/dialog';
import type { StoryEventDef } from '../score';
import type { ExperienceScene } from './scene';
import type { PostSchoolRoute } from './univ-career';

export const UNIV_DAILY = {
  living: 'story.univ.living',
  entrance: 'story.univ.entrance',
  cafeOrder: 'story.univ.part-time.order',
  partTime: 'story.univ.part-time',
  thesis: 'story.univ.thesis',
} as const;

export const UNIV_CAFE_AREA = 'neighbor-shop-cafe-interior';
export const UNIV_CAFE_MASTER = 'town.neighbor.cafe-master';
export const UNIV_CAFE_CUSTOMER_KEY = 'univ.cafe.aoi';
export const UNIV_CAFE_COUNTER_KEY = 'shopping.cafe.clerk';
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
        result: ['隣町の部屋を借りた。初期費用は出せる分を自分で払い、足りない分を母が払った。', '母と月の支出を書き出して、家賃の支払日をカレンダーに入れた。'],
        score: { growth: 2, moneyYen: -150_000 }, payUpToBalance: true,
        effects: [
          { kind: 'ability', ability: 'living', gain: 'medium', reason: '初期費用と月々の支出を分けて見積もった' },
          { kind: 'relationship', personId: home, gain: 'small', reason: '引っ越しの費用を母と相談した' },
        ],
      },
      {
        id: 'home', label: '実家から通う（切替時の支払い0円）',
        result: ['実家から電車で通う。母と支払いの分担を確認して、朝に乗る電車を決めた。'],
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
  intro: ['最初の授業では、気になったことを一行ずつノートに書いたよ。教室が閉まる前に、ここでどう過ごすか考えてみようか。'],
  prompt: '授業のあと、何をしてみる？',
  choices: [
    {
      id: 'circle', label: 'ハルとサークルの見学に行く',
      result: ['見学でハルが声をかけてくれた。二人で、次の活動で来た人に渡す案内を折った。'],
      score: { ties: 2 },
      effects: [{ kind: 'relationship', personId: 'town.park.friend', gain: 'small', reason: 'ハルとサークルの準備を手伝った' }],
      memory: '大学のサークルで、一生の友達ができた。',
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
    '実際に使ってもらうと分かりやすいからね。アオイさんが、できたマップを持って駅から歩いてみてくれるって。',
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
  title: '初めての担当仕事', speaker: '職場の先輩',
  intro: ['初出勤おめでとう。今日から一緒に仕事を覚えていこう。ここが私たちの担当フロアだよ。', '隣町のカフェから、催しで使う備品の手配を頼まれたよ。店から来たメモには、受け取り希望日と品目が書いてある。あとの担当者も分かるように記録して渡そう。'],
  prompt: '引継ぎメモをどう整える？',
  choices: [
    {
      id: 'read-together', label: '先輩と依頼を読み合わせ、受け取り日を先頭に書く',
      result: ['先輩がメモを受け取って、受け取り日と品目を指さして確認した。先に日付があるので次の担当も予定を組める。', 'この期間の給料を受け取った。'],
      score: { moneyYen: 180_000, ties: 1 },
      effects: [
        { kind: 'ability', ability: 'communication', gain: 'medium', reason: '先輩と依頼を確認して引継ぎメモを渡した' },
        { kind: 'relationship', personId: 'work.office.mentor', gain: 'small', reason: '初めての引継ぎを先輩と進めた' },
      ],
      memory: '最初に任された仕事を、先輩と読み合わせて引き継いだ。',
    },
    {
      id: 'checklist', label: '品目を受け取り順に並べ、後から動く人に渡す',
      result: ['先輩がメモを受け取った。受け取り場所も書いておくと、次の担当が迷わず動けそうだ。', 'この期間の給料を受け取った。'],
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

export const UNIV_CAFE_ORDER: ExperienceScene = {
  trigger: { type: 'interact', eventKey: UNIV_CAFE_CUSTOMER_KEY, areaIds: [UNIV_CAFE_AREA] },
  event: event({
    id: UNIV_DAILY.cafeOrder, title: 'カフェで注文を聞く', speaker: 'アオイ',
    intro: ['こんにちは。マスター、忙しそうだね。注文を伝えるのを手伝ってくれる？ 私はあったかい紅茶を一つお願い。'],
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
      intro: ['注文票を持ってきてくれてありがとう。温かい紅茶を一つだね。こちらで用意して席へ届けるよ。', '助かったよ。よかったら、これからも空いている日に店を手伝ってみない？'],
      prompt: employed ? '手伝いの誘いにどう答える？' : 'これからどれくらい手伝う？',
      choices: [
        {
          id: employed ? 'help-often' : 'many', label: employed ? '店が忙しい日に手伝う' : '週5日入る',
          result: employed ? ['休みの日に店が忙しい時間を手伝った。仕事のある日は自分の時間も確保する。'] :
            ['それから数か月、週5日のシフトに入り、バイト代を20万円貯めた。授業がある日は、前の晩に持ち物を用意することにした。'],
          score: employed ? { growth: 1 } : { moneyYen: 200_000 },
          effects: [
            { kind: 'ability', ability: 'fitness', gain: 'small', reason: '店が立て込む時間に接客した' },
            { kind: 'relationship', personId: UNIV_CAFE_MASTER, gain: 'small', reason: 'カフェの接客を手伝った' },
          ],
          ...(employed ? { memory: 'マスターと役割を分けて、混み合う時間に店を手伝った。' } : {}),
        },
        {
          id: employed ? 'help-sometimes' : 'few', label: employed ? '空いた休日にときどき手伝う' : '週2日にして、授業や友達との時間を取る',
          result: employed ? ['空いた休日に顔を出して常連と話した。マスターから「自分の時間も大切に」と声をかけられた。'] :
            ['それから数か月、週2日のシフトに入り、バイト代を8万円貯めた。常連の話を聞くうちに顔なじみになり、授業や友達との予定も組めた。'],
          score: employed ? { ties: 1 } : { moneyYen: 80_000, ties: 1 },
          effects: [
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

const finalProjects: Record<PostSchoolRoute, { title: string; intro: string; deep: string; team: string; speaker: string }> = {
  university: {
    title: '卒業論文', intro: '本屋で集めた資料は、同じ町でも違う時期の記録が混ざっているね。どう整理して読み手に伝えようか。',
    deep: '一つの出来事について、前後の時期の資料を読み比べる', team: 'アオイとお互いの原稿を読み、分かりにくい箇所を伝え合う', speaker: '指導の先生',
  },
  vocational: {
    title: '卒業制作の展示', intro: '卒業制作の案内マップを展示しよう。その前に、初めて見る人でも迷わず使えるか確かめておきたいね。',
    deep: '自分でマップのとおりに歩いて、分かりにくい所を直す', team: 'アオイにマップで歩いてもらい、迷った所を聞く', speaker: '実習の先生',
  },
  employment: {
    title: '次の担当への引継ぎ', intro: '最初に作った引継ぎメモ、よく使っているよ。次に使う人のために、もう少し見やすくしようか。',
    deep: '手順を読み直し、迷いやすい受け取り場所を図にする', team: '同僚とメモを見ながら、迷ったところを一緒に直す', speaker: '職場の先輩',
  },
};

export function univFinalProject(route: PostSchoolRoute): StoryEventDef {
  const final = finalProjects[route];
  return event({
    id: UNIV_DAILY.thesis, title: final.title, speaker: final.speaker, intro: [final.intro],
    prompt: 'どう仕上げる？',
    choices: [
      {
        id: route === 'university' ? 'deep' : route === 'vocational' ? 'test-drawing' : 'clarify-handoff', label: final.deep,
        result: ['実際に順番どおりに確かめて、分かりにくかった所を直した。'],
        score: { growth: 2 },
        ...(route === 'university' ? { memory: '卒業論文を、とことん調べて書き上げた。' } : {}),
        effects: [{ kind: 'ability', ability: route === 'university' ? 'study' : 'creativity', gain: 'small', reason: '読み手に伝わるように資料を見直した' }],
      },
      {
        id: route === 'university' ? 'team' : route === 'vocational' ? 'show-drawing' : 'share-handoff', label: final.team,
        result: ['ほかの人に見てもらうと、自分では分かりやすいと思っていた所でつまずいていた。もらった意見を取り入れて仕上げた。'],
        score: { growth: 1, ties: 1 },
        effects: [{ kind: 'ability', ability: 'communication', gain: 'small', reason: '相手の話を聞いて資料を直した' }],
      },
    ],
  });
}
