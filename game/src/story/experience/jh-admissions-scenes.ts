import type { StoryChoiceDef, StoryEventDef } from '../score';
import { JH_ADMISSIONS, JH_COURSES, JH_COURSE_SEARCH, type JhPreparationAbility } from './jh-admissions';
import type { ExperienceScene } from './scene';

function scene(event: Omit<StoryEventDef, 'category' | 'trigger'>): StoryEventDef {
  return { ...event, category: 'daily', trigger: { eventKey: event.id } };
}

export const JH_ORIENTATION_ACTOR = 'school.teacher';
export const JH_RECEPTION_ACTOR = 'school.high.teacher';
export const JH_EXAM_TICKET_ITEM = 'exam-ticket';

export const JH_ORIENTATION = scene({
  id: JH_ADMISSIONS.orientation, title: '進路の準備', speaker: '担任の先生',
  intro: [
    `通うとしたら、授業のあとに何をして過ごしたい？ スマホで「${JH_COURSE_SEARCH}」を検索すると、在校生の話も読めるよ。`,
    '聞いてみたいことがあればまた声をかけてね。アオイも問題を持ち寄って勉強したいって言っていたよ。',
  ],
});

interface PreparationOption extends StoryChoiceDef {
  abilities: readonly JhPreparationAbility[];
}

interface PreparationScene extends ExperienceScene<StoryEventDef & { choices: PreparationOption[] }> {
  personId: string;
  memoryId: string;
}

function preparation(eventKey: string, personId: string, memoryId: string,
  event: Omit<StoryEventDef, 'category' | 'trigger' | 'choices'> & { choices: PreparationOption[] }): PreparationScene {
  return { trigger: { type: 'interact', eventKey }, personId, memoryId, event: { ...scene(event), choices: event.choices } };
}

export const JH_PREPARATION_LIMIT = 2;

/** Each conversation gives a different piece of advice or a task to do together. */
export const JH_PREPARATION: readonly PreparationScene[] = [
  preparation('school.teacher', 'school.junior-high.teacher', 'jh.exam.teacher', {
    id: 'story.jh.admissions.ask-teacher', title: '担任と入試の対策', speaker: '担任の先生',
    intro: ['どのコースでも、答えにたどり着くまでに何を考えたか聞かれるよ。短い問題を一緒に見てみようか。'],
    prompt: '先生と何を練習する？',
    choices: [
      { id: 'evidence', label: '表から根拠になる数字を探す', abilities: ['study'],
        result: ['先生が「比較するなら同じ月を見てごらん」と表を指した。行をそろえると、言いたかったことを数字で説明できた。'],
        memory: '担任と、表から根拠を探す練習をした。' },
      { id: 'diagram', label: '言葉で詰まった説明を図にしてみる', abilities: ['creativity'],
        result: ['先生が「ここからここへ矢印を足したらどう？」と言った。相手が初めて読む順番で並べると、説明が短くなった。'],
        memory: '担任と、説明を相手に伝わる図に描き直した。' },
    ],
  }),
  preparation('school.classmate', 'school.junior-high.classmate', 'jh.exam.study-together', {
    id: 'story.jh.admissions.study-together', title: 'アオイと出題し合う', speaker: 'アオイ',
    intro: [
      '割合の問題、私が作ってきたよ。「120人のうち30人が電車通学。電車通学の人は何パーセント？」',
      '答えに丸をつけるだけだと私も分からないままだから、どう考えたか教えて。次は私が、あなたの苦手な問題を説明するね。',
    ],
    prompt: 'アオイにどう説明する？',
    choices: [
      { id: 'divide', label: '30を120で割って、100を掛ける', abilities: ['study'],
        result: ['「25%だね。そうか、比べるもとの数は120だ」。今度はアオイが、あなたのノートの速さの問題に図を描いてくれた。'],
        memory: 'アオイと割合と速さの問題を教え合った。' },
      { id: 'diagram', label: '120人を30人ずつの4組に分けて描く', abilities: ['study', 'communication'],
        result: ['「4組のうち1組だから、25%か。図だと分かる！」。今度はアオイが、速さの問題を線分で表すところを一緒に考えてくれた。'],
        memory: 'アオイと、図を使ってお互いの苦手な問題を説明した。' },
    ],
  }),
  preparation('home.mother', 'family.mother', 'jh.exam.family', {
    id: 'story.jh.admissions.ask-mother', title: '母と受験の日を確認', speaker: '母',
    intro: ['初めて行く場所だと、一つ迷うだけで焦ることがあるよね。出かける前に、一緒に確かめておくことはある？'],
    prompt: '母と何を確認する？',
    choices: [
      { id: 'route', label: '駅から会場まで、地図を見ながら決める', abilities: ['living'],
        result: ['駅の出口から歩く道を指でたどった。母は「迷ったら駅の人に高校の方向を聞けばいいよ」と地図の端に書いてくれた。'],
        memory: '母と、駅から受験会場までの道を地図で確かめた。' },
      { id: 'question', label: '受付で困ったときの聞き方を練習する', abilities: ['communication'],
        result: ['母が受付係になって「どちらのコースを受けますか？」と聞いた。コース名を言ってから聞きたいことを伝えると、話が早かった。'],
        memory: '母と、受付で名前を伝えたり質問したりする練習をした。' },
    ],
  }),
  preparation('park.friend', 'town.park.friend', 'jh.exam.friend', {
    id: 'story.jh.admissions.ask-friend', title: 'ハルと放課後の話', speaker: 'ハル',
    intro: ['高校のことばっかり考えてたら肩がこってきた。少し歩かない？ 入学したら放課後に何してみたいか、聞きたいな。'],
    prompt: 'ハルとどう過ごす？',
    choices: [
      { id: 'walk', label: '公園を一周しながら話す', abilities: ['fitness'],
        result: ['歩くうちに体が温まった。ハルは「一緒のコースじゃなくても、帰りの電車で最近のことを話せるよ」と笑った。'],
        memory: '受験前、ハルと歩きながら高校の放課後を想像した。' },
      { id: 'listen', label: 'ベンチでお互いの気になる部活を話す', abilities: ['communication'],
        result: ['ハルは話を聞いて「見学で聞きたいことが一つ決まったね。私は練習の日を聞こうかな」とメモした。'],
        memory: 'ハルと部活の見学で尋ねたいことを考えた。' },
    ],
  }),
];

export const JH_APPLICATION = scene({
  id: JH_ADMISSIONS.application, title: '出願先を決める', speaker: '担任の先生',
  intro: ['授業や通学のことも考えて、今いちばん通ってみたいコースを選ぼう。'],
  prompt: 'どのコースに出願する？',
  choices: JH_COURSES.map(course => ({
    id: course.id, label: `${course.name}に出願する`,
    result: [`${course.name}の出願を受け付けた。受験票を受け取ったら、試験の日は隣町高校の受付で見せよう。`],
    memory: `隣町高校の${course.name}に出願した。`,
  })),
});

export const JH_TICKET = scene({
  id: JH_ADMISSIONS.ticket, title: '受験票を受け取る', speaker: '担任の先生',
  intro: ['こちらが受験票です。名前と受験番号を確かめて、当日は隣町高校の受付で見せてね。'],
});

export const JH_RECEPTION = scene({
  id: JH_ADMISSIONS.reception, title: '受験票を見せる', speaker: '受付係',
  intro: ['受験票を確認しました。番号と同じ席に座ってください。スマホは電源を切って、かばんへ。'],
});

export const JH_EXAM_WAITING_LINES = ['まもなく試験が始まります。席で静かにお待ちください。'];

export const JH_EXAM = scene({
  id: JH_ADMISSIONS.exam, title: '高校入試', speaker: '試験監督',
  intro: ['始めてください。', '最初のページに、解き方がすぐに思いつかない問題があった。'],
  prompt: '何から手をつける？',
  choices: [
    { id: 'skip', label: '印をつけて、次の問題を先に読む',
      result: ['解ける問題から進め、最後に印のところへ戻った。途中までの考えを書いて提出した。', '試験監督の「そこまでです」を聞いて鉛筆を置いた。スマホで結果を確かめられる。'],
      memory: '高校入試では解ける問題を進め、最後に難しい問題へ戻った。' },
    { id: 'stuck', label: '分かっていることを図に描き出す',
      result: ['図を描いてみると、どこまで考えられたか整理できた。次のページも見直して提出した。', '試験監督の「そこまでです」を聞いて鉛筆を置いた。スマホで結果を確かめられる。'],
      memory: '高校入試では難しい問題を図にして、考えを整理した。' },
  ],
});

export const JH_ENROLLMENT = scene({
  id: JH_ADMISSIONS.schoolChoice, title: '進学するコースを決める', speaker: '自分',
  intro: [], prompt: '春からどのコースで過ごす？',
  choices: JH_COURSES.map(course => ({
    id: course.id, label: `${course.name}への進学を決める`,
    result: [`春から隣町高校の${course.name}へ通う。${course.commute}`],
    memory: `隣町高校の${course.name}で高校生活を始めた。`,
  })),
});

export const JH_ADMISSIONS_INTERACTIONS = [
  { event: JH_ORIENTATION, trigger: { type: 'interact', eventKey: JH_ORIENTATION_ACTOR } },
  { event: JH_TICKET, trigger: { type: 'interact', eventKey: JH_ORIENTATION_ACTOR },
    handoff: { kind: 'receive', itemId: JH_EXAM_TICKET_ITEM, unavailable: ['受験票をかばんに入れられない。持ち物を確かめてから声をかけよう。'] } },
  { event: JH_RECEPTION, trigger: { type: 'interact', eventKey: JH_RECEPTION_ACTOR },
    handoff: { kind: 'show', itemId: JH_EXAM_TICKET_ITEM, unavailable: ['受験票を確認できません。かばんの中を確かめてください。'] } },
] as const satisfies readonly ExperienceScene[];

/** Those registering the experience can add these to the existing story event catalogue. */
export const JH_ADMISSIONS_EVENTS = [
  JH_ORIENTATION, ...JH_PREPARATION.map(entry => entry.event), JH_APPLICATION, JH_TICKET, JH_RECEPTION, JH_EXAM, JH_ENROLLMENT,
] as const;
