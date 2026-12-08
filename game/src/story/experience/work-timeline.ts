import type { InteractionDef } from '../../core/types';
import { narrationLine } from '../../events/dialog';
import type { LifeState } from '../../events/life-state';
import type { StoryStage, StoryStep } from '../config';
import type { StoryEventDef } from '../score';
import type { LegacyStepInsertion, StorySave } from '../state';
import type { ExperienceRegistration, ExperienceWindow } from './registry';
import { WORK_INVOICE_ACTOR } from './work-invoice';
import { WORK_REGISTRATION } from './work-registration';

export const WORK_TIMELINE = {
  onboarding: 'story.work.onboarding',
  accountSetup: 'story.work.account-setup',
  firstAssignment: 'story.work.first-assignment',
  payday: 'story.work.payday',
  project: 'story.work.project',
  mentor: 'story.work.mentor',
  careerReview: 'story.work.career-review',
  nextTeam: 'story.work.next-team',
} as const;

const office = { name: '会社ビル2階の業務部', areaIds: ['office-interior'], facilityId: 'office' };
const cafeteria = { name: '会社ビル9階の社員食堂', areaIds: ['office-floor-9'], facilityId: 'office' };
const at = (id: string): ExperienceWindow => ({ stageId: 'work', stepIds: [id] });
const event = (def: Omit<StoryEventDef, 'trigger'>): StoryEventDef => ({ ...def, trigger: { eventKey: def.id } });
const ability = (reason: string) => ({ kind: 'ability' as const, ability: 'communication' as const, gain: 'small' as const, reason });

const onboarding = event({
  id: WORK_TIMELINE.onboarding, title: '配属初日・給与の正式な手続き', category: 'daily', speaker: '職場の先輩',
  intro: [narrationLine('同じ日の午前。チームへの挨拶を終え、先輩と給与の手続きの案内を開いた。'),
    '仕事の承認は上司、取引先への送金は経理、給与口座の手続きは人事が担当する。用件ごとに連絡先が違うんだ。',
    '給与の登録先は人事の社内ポータル。本人名義の口座情報を登録するか、登録済みの内容を確認してね。通帳やカードの現物は会社へ渡さないよ。'],
  prompt: '給与の登録先と内容を、どう確かめる？',
  choices: [
    { id: 'contacts', label: '社内の人事連絡先で、登録先を確かめる',
      result: ['先輩と一緒に人事・経理・情報システムの社内連絡先を確認した。給与口座の内容も正規のポータルで確かめた。'],
      score: { ties: 1 }, effects: [ability('配属先の役割と相談先を確認した')],
      memory: '配属初日に、仕事の役割と正規の給与手続きを先輩と確かめた。' },
    { id: 'manual', label: '手順書を見ながら、給与口座の登録内容を照合する',
      result: ['注文から見積・経理への引き継ぎまでをメモした。給与口座は正規のポータルで確認し、人事の連絡先も控えた。'],
      score: { growth: 1 }, effects: [{ kind: 'ability', ability: 'study', gain: 'small', reason: '担当業務と正式な手続きを整理した' }],
      memory: '仕事と給与手続きのメモを作り、困ったときの連絡先を控えた。' },
  ],
});

const accountSetup = event({
  id: WORK_TIMELINE.accountSetup, title: '配属初日・会社用アカウント', category: 'security', speaker: '自分',
  intro: [narrationLine('同じ日の午後。貸与されたPCで、この部署の業務システムを初めて使う。'),
    '初期パスワードを変更する画面だ。仕事のアカウントは、私用のサービスとは別に管理する必要がある。'],
  prompt: '会社用アカウントをどう準備する？',
  choices: [
    { id: 'unique', label: '会社専用のパスワードと追加の認証を設定する',
      result: ['会社の手順に沿って専用のパスワードと追加の認証を設定した。復旧するときの社内窓口も確認した。'],
      score: { judgment: 'safe' }, memory: '会社用アカウントを私用と分け、追加の認証と復旧窓口を確認した。' },
    { id: 'reuse', label: '覚えている私用パスワードを使い、追加設定を後回しにする',
      result: ['私用サービスと同じパスワードを設定し、追加の認証は後で設定しようと画面を閉じた。'],
      score: { judgment: 'risky' }, memory: '会社用アカウントにも私用のパスワードを使い、追加の認証を後回しにした。' },
    // パソコン画面で、パスワードと追加の認証を別々に決めたときの組み合わせ（2026-12-08 の試遊の指摘で追加）。
    { id: 'unique-later', label: '会社専用のパスワードにし、追加の認証は後回しにする',
      result: ['会社専用のパスワードに変更した。追加の認証は、期限までに設定することにして画面を閉じた。'],
      score: { judgment: 'normal' }, memory: '会社用アカウントを私用と分けたが、追加の認証は後回しにした。' },
    { id: 'reuse-mfa', label: '私用と同じパスワードにし、追加の認証を設定する',
      result: ['私用サービスと同じパスワードにしたが、追加の認証は設定した。確認コードがなければサインインできない状態になった。'],
      score: { judgment: 'normal' }, memory: '会社用アカウントに私用と同じパスワードを使ったが、追加の認証は設定した。' },
  ],
});

const firstAssignment = event({
  id: WORK_TIMELINE.firstAssignment, title: '配属2週間・初めての見積書', category: 'daily', speaker: '職場の先輩',
  intro: [narrationLine('歓迎会から2週間。手順を教わりながら、初めて一件の注文を担当することになった。'),
    '注文は見本用の箱を12箱、来週の水曜まで。まず内容を整理して、送る前に一緒に確認しよう。'],
  prompt: '見積書をどう準備する？',
  choices: [
    { id: 'checklist', label: '数量・単価・納期を確認表にまとめる',
      result: ['注文票と見積書を一項目ずつ照合し、先輩の確認を受けて送った。取引先から、その内容で進めてほしいと返事が届いた。'],
      score: { growth: 1 }, effects: [{ kind: 'ability', ability: 'study', gain: 'small', reason: '注文票と見積書を照合した' }],
      memory: '最初の見積書を確認表で照合し、先輩の確認を受けて納品につなげた。' },
    { id: 'ask-client', label: '納品日の使い方を聞き、先輩と確認する',
      result: ['取引先が水曜の朝に使うと分かり、前日までの納品を相談した。数量と単価も先輩と照合し、了承を得て送った。'],
      score: { ties: 1, growth: 1 }, effects: [ability('相手が必要とする日時を確かめ、納期を相談した')],
      memory: '最初の仕事で取引先の予定を聞き、先輩と納期を調整した。' },
  ],
});

const payday = event({
  id: WORK_TIMELINE.payday, title: '配属1か月・給与の日の昼休み', category: 'daily', speaker: '同期',
  intro: [narrationLine('配属から1か月。最初の締め日を終え、給与明細を確認して9階の食堂へ来た。'),
    'ひと月お疲れさま。ここで昼休みに会えると、普段と少し違う話もできるね。',
    narrationLine('今月は手取り20万円から、住居・食費などの生活費10万円を取り分けた。残り10万円を、これからの暮らしに使える。')],
  prompt: '今月の余裕を、どう使っていこう？',
  choices: [
    { id: 'save', label: 'いざというときの貯金を作る',
      result: ['使う予定のない分を取り分け、毎月の支出を見直す日を決めた（生活費を除いた残り +100,000円）。'],
      score: { growth: 1, moneyYen: 100_000 }, memory: '給与と生活費を確かめ、無理のない貯金を始めた。' },
    { id: 'balance', label: '楽しみに使う分と、残す分を決める',
      result: ['趣味や人と会うための予算を決め、残りを貯金することにした（生活費を除いた残り +100,000円）。'],
      score: { ties: 1, moneyYen: 100_000 }, memory: '給与と生活費を確かめ、趣味や人と会う時間も含めて予算を考えた。' },
  ],
});

/** 案件の担当の席を回って、進み具合を聞く。記録だけで、選択はない。 */
export const WORK_PROJECT_PROGRESS_ID = 'story.work.project.progress';
const projectProgress = event({
  id: WORK_PROJECT_PROGRESS_ID, title: '案件の進み具合を聞く', category: 'daily', speaker: '同僚',
  when: [{ kind: 'experienced', eventId: WORK_PROJECT_PROGRESS_ID, value: false }],
  intro: [narrationLine('案件の担当の席を回り、進み具合を聞いた。'),
    '一つ目と三つ目の担当は、予定どおり進んでいます。',
    '二つ目の担当の分は、先方の確認待ちで、納品が数日遅れそうです。',
    '先方に日程を相談するには、決まるまで少し時間がかかります。変更を資料に残すなら、今ある変更を全部拾う手間がありますね。'],
});

/** 進み具合を聞く前に先輩へ話しかけたときの促し。 */
const projectPrompt = event({
  id: 'story.work.project.prompt', title: '案件の前に、進み具合を聞く', category: 'daily', speaker: '職場の先輩',
  when: [{ kind: 'experienced', eventId: WORK_PROJECT_PROGRESS_ID, value: false }],
  intro: ['今回の案件の話をしたいんだ。その前に、2階の同僚の席で、各担当の進み具合を聞いてきてくれる？', '聞いたあとで、もう一度声をかけてね。'],
});

const project = event({
  id: WORK_TIMELINE.project, title: '配属1年目の終わり・チームの案件', category: 'daily', speaker: '職場の先輩',
  when: [{ kind: 'experienced', eventId: WORK_PROJECT_PROGRESS_ID }],
  intro: [narrationLine('その後も注文と納品の仕事を重ね、配属1年目の終わりが近づいた。今度はチームで大きな案件を担当する。席を回って、各担当の進み具合も聞いた。'),
    '複数の店舗へ同じ日に届ける案件だよ。二つ目の担当の分が、遅れそうだと聞いたね。',
    '先方への相談も、資料を整えることも、どちらも手間はかかるよ。自分の考えを聞かせてくれる？'],
  prompt: '二つ目の担当の遅れを聞いて、どう進める？',
  choices: [
    { id: 'schedule', label: '二つ目の担当の遅れた分を、先方に納期を相談します',
      result: ['遅れそうな分を早めに先方へ伝え、納品の日程を相談した。数週間後、納品を終え、2階の打ち合わせ席で報告会を開いた。'],
      score: { ties: 1, growth: 1 }, effects: [ability('複数の担当者と予定を調整した')],
      memory: '1年目の案件で、チームの予定を調整して納品を終えた。' },
    { id: 'records', label: '二つ目の担当の遅れも含めて、変更を資料にまとめます',
      result: ['遅れの分も含め、店舗ごとに資料をまとめ、変更した箇所を皆が確かめられるようにした。数週間後、納品を終え、2階の打ち合わせ席で報告会を開いた。'],
      score: { growth: 2 }, effects: [{ kind: 'ability', ability: 'study', gain: 'small', reason: '案件の資料を整理して引き継げる形にした' }],
      memory: '1年目の案件で、確認と引き継ぎに使える資料を作った。' },
  ],
});

const mentor = event({
  id: WORK_TIMELINE.mentor, title: '配属3年・後輩との引き継ぎ', category: 'daily', speaker: '職場の後輩',
  intro: [narrationLine('さらに仕事を重ね、配属から3年。チームに加わった後輩へ、注文と月末の確認業務を教えることになった。'),
    '今日からよろしくお願いします。まず、どこで誰に確認するのかを教えてもらえますか？',
    narrationLine('自分が内容を確認し、承認が必要なものは上司へ、実際の送金は経理へ引き継ぐ。担当の境目から一緒に確かめた。')],
  prompt: '後輩に、どう仕事を引き継ぐ？',
  choices: [
    { id: 'together', label: '一件を一緒に処理し、確認する順を見せる',
      result: ['注文票から納品、請求の照合までを一緒に進めた。迷ったときは、途中でも相談してよいと伝えた。'],
      score: { ties: 1, growth: 1 }, effects: [ability('仕事の確認手順を実例で伝えた'),
        { kind: 'relationship', personId: 'work.office.junior', gain: 'small', reason: '後輩と初めての仕事を進めた' }],
      memory: '後輩と一件の仕事を進め、途中でも相談できる関係を作った。' },
    { id: 'guide', label: '手順書を読み合わせ、相談の時間を決める',
      result: ['後輩の疑問を書き込み、毎日の短い相談時間を決めた。担当者と資料の場所も手順書へ追記した。'],
      score: { ties: 1, growth: 1 }, effects: [{ kind: 'ability', ability: 'study', gain: 'small', reason: '引き継ぎ手順を後輩と整えた' },
        { kind: 'relationship', personId: 'work.office.junior', gain: 'small', reason: '後輩が相談できる時間を作った' }],
      memory: '後輩と手順書を読み合わせ、定期的に相談する時間を作った。' },
  ],
});

const careerReview = event({
  id: WORK_TIMELINE.careerReview, title: '配属5年・働き方を比べる準備', category: 'daily', speaker: '職場の先輩',
  intro: [narrationLine('配属から5年。仕事を任され、後輩に教える機会も増えた。今の働き方を振り返る面談の日だ。'),
    '今のチームで役割を広げることも、別の環境で経験を積むこともできるね。これから大切にしたい条件を整理してみよう。',
    narrationLine('同じビル3階の別会社で働く先輩から、募集の案内も届いている。仕事内容、給与、勤務時間と家での予定を並べた。')],
  prompt: '今の職場に残る道もある。応募先との面談では、特に何を確かめよう？',
  choices: [
    { id: 'role', label: '任される仕事と、学べることを比べる',
      result: ['今の職場で続けられる担当や後輩の育成と、応募先の業務を比べた。新しく覚える仕事や研修について、面談で聞きたいことをメモした。',
        '応募書類を送り、採用担当との面談に進むことにした。内定を受けるかは、書面の条件を確認してから決める。'],
      score: { growth: 1 }, memory: '今の仕事と別会社の募集を比べ、任される役割を確かめた。' },
    { id: 'life', label: '勤務時間と収入、暮らしの予定を比べる',
      result: ['勤務時間や繁忙期、毎月の給与と一度だけの支度金を分けてメモした。暮らしの予定と両立できるか、面談で確かめたいことが見えてきた。',
        '応募書類を送り、採用担当との面談に進むことにした。内定を受けるかは、書面の条件を確認してから決める。'],
      score: { ties: 1 }, memory: '勤務時間・収入と暮らしの予定を並べ、次の働き方を考えた。' },
  ],
});

const nextTeam = event({
  id: WORK_TIMELINE.nextTeam, title: '働き方を選んで3か月', category: 'daily', speaker: '職場の先輩',
  intro: [narrationLine('転職か残留かを決めてから3か月。選んだ職場で、次の仕事が日常になってきた。'),
    'ひと区切りついたね。これからも続けたいことを、今日の面談で話そう。'],
  prompt: 'これからの仕事で大切にしたいことは？',
  choices: [
    { id: 'people', label: '一緒に働く人が相談しやすい時間を作る',
      result: ['互いの進み具合を聞ける時間を決めた。忙しい時期も、仕事や暮らしの変化を相談しながら続けていこう。'],
      score: { ties: 1 }, memory: '選んだ職場で、相談しながら働き続けるための時間を作った。' },
    { id: 'skills', label: '得意な仕事を深め、手順を共有する',
      result: ['経験を手順書へ残し、次に学ぶことを決めた。仕事や暮らしの変化に合わせて、また見直していこう。'],
      score: { growth: 1 }, memory: '選んだ職場で、経験を共有しながら得意な仕事を深めていくと決めた。' },
  ],
});

const accountPc: InteractionDef = {
  id: 'work-account-pc', kind: 'object', name: '貸与されたPC', x: 12, y: 7, solid: false,
  eventKey: 'story.work.account-pc', lines: ['配属先の業務システムを準備しよう。'],
};
const lunchColleague: InteractionDef = {
  id: 'work-welcome-colleague', kind: 'npc', name: '同期', sprite: 'office-worker-2', x: 10, y: 9,
  facing: 'right', solid: true, eventKey: 'story.work.payday-colleague', lines: ['お疲れさま。ひと月たったね。'],
};
const projectColleague: InteractionDef = {
  id: 'work-project-colleague', kind: 'npc', name: '同僚', sprite: 'office-worker-2', x: 12, y: 9,
  facing: 'left', solid: true, eventKey: 'story.work.project.colleague', lines: ['案件の進み具合、気になりますよね。'],
};
const required = (definition: StoryEventDef, areaIds = office.areaIds, eventKey = 'office.mentor') => ({
  scene: { event: definition, trigger: { type: 'interact' as const, areaIds, eventKey } },
  mode: 'required' as const, at: at(definition.id),
});
const addedEvents = [onboarding, accountSetup, firstAssignment, payday, projectProgress, projectPrompt, project, mentor, careerReview, nextTeam];
const stepEvents = addedEvents.filter(definition => definition !== projectProgress && definition !== projectPrompt);
const addedSteps: StoryStep[] = stepEvents.map(definition => ({ eventId: definition.id,
  trigger: { kind: 'place', place: definition.id === payday.id ? cafeteria : office } }));

export const WORK_TIMELINE_REGISTRATION = {
  events: addedEvents,
  steps: addedSteps,
  scenes: [required(onboarding), required(accountSetup, office.areaIds, accountPc.eventKey!), required(firstAssignment),
    required(payday, cafeteria.areaIds, lunchColleague.eventKey!),
    { scene: { event: projectProgress, trigger: { type: 'interact' as const, areaIds: office.areaIds, eventKey: projectColleague.eventKey! } },
      mode: 'preparation' as const, at: at(project.id) },
    { scene: { event: projectPrompt, trigger: { type: 'interact' as const, areaIds: office.areaIds, eventKey: 'office.mentor' } },
      mode: 'preparation' as const, at: at(project.id) },
    required(project),
    required(mentor, office.areaIds, WORK_INVOICE_ACTOR.eventKey), required(careerReview),
    required(nextTeam, ['office-interior', 'office-floor-3'])],
  placements: [
    { at: at(accountSetup.id), areaId: 'office-interior', interaction: accountPc },
    { at: at(payday.id), areaId: 'office-floor-9', interaction: lunchColleague },
    { at: at(project.id), areaId: 'office-interior', interaction: projectColleague },
    { at: at(mentor.id), areaId: 'office-interior', interaction: WORK_INVOICE_ACTOR },
  ],
  mail: stepEvents.map(definition => ({
    id: `${definition.id}.notice`, from: definition.id === mentor.id ? '職場の後輩' : '職場の先輩',
    fromAddress: 'team@company.example', subject: definition.title,
    body: definition.id === payday.id ? '今月の給与明細を確認したら、昼休みに9階の食堂で会いましょう。中央のエレベーターから上がれます。'
      : definition.id === accountSetup.id ? '業務システムの初期設定をお願いします。2階の自席のPCから始められます。'
      : definition.id === mentor.id ? '引き継ぎについて教えてください。2階でお待ちしています。'
      : definition.id === careerReview.id ? '配属から5年。今の会社で続けたい仕事と、紹介された募集の条件を並べてみましょう。2階でお待ちしています。'
      : definition.id === project.id ? '案件の進み具合を、2階の同僚の席で聞いてきてください。聞いたあとで、先輩と進め方を話しましょう。'
      : definition.id === nextTeam.id ? '働き方を決めて3か月の面談です。今の職場の先輩へ声をかけてください。転職した方は3階、同じ会社の方は2階です。'
      : '担当の仕事について、2階で一緒に話しましょう。先輩へ声をかけてください。',
    at: at(definition.id),
  })),
} satisfies ExperienceRegistration;

const LIFT = '1階ロビー中央のエレベーターで';
/** 2階（業務部）の人と物の位置。office-tower.ts とこのファイル・work-invoice.ts・work-followups.ts の配置に合わせる。 */
export const WORK_FLOOR2 = {
  /** 先輩（16,6）：右側の打ち合わせ机の上手。 */
  mentor: '会社ビル2階（業務部）の右側、打ち合わせ机のそばにいる先輩',
  /** 後輩（13,5）：エレベーター（10〜12,2）を出てすぐ右。 */
  junior: '会社ビル2階（業務部）の、エレベーターを出てすぐ右にいる後輩',
} as const;
/**
 * 社会人の各ステップの目標文。どの階の、誰に話しかけるかまで書く
 * （試遊の指摘：先輩や同期が何階にいるのか分からない。「配属先の先輩へ行こう」は意味が通らない）。
 * メールで始まる出来事は、差出人と件名まで書く（試遊の指摘：「受信トレイに来た連絡」ではどのメールか分からない）。
 * 時間がたつと起きる出来事（給与口座の連絡・不正ログイン・不正送金）は、残り秒数と一緒に director.ts の anywhereDetail が出す。
 */
export const WORK_STEP_HINTS: Readonly<Partial<Record<string, string>>> = {
  'story.work.first-day': `会社ビルへ出勤。${LIFT}2階（業務部）に上がり、右側の打ち合わせ机のそばにいる先輩に話しかけよう`,
  [WORK_TIMELINE.onboarding]: `${WORK_FLOOR2.mentor}と、給与の手続きを確かめよう`,
  [WORK_TIMELINE.accountSetup]: '会社ビル2階（業務部）の、エレベーターを出て正面にある自分の席で、貸与されたPCを調べよう',
  'story.work.welcome': '歓迎会。隣町の駅の南にある居酒屋へ行き、店内の同期に話しかけよう（会社ビル2階の中央にいる同期も道を教えてくれる）',
  [WORK_TIMELINE.firstAssignment]: `${WORK_FLOOR2.mentor}に話しかけ、初めての見積書を作ろう`,
  'story.work.account-frozen': 'スマホの「メール」で、銀行からのお知らせ「お取引に関するご連絡」を開こう',
  [WORK_TIMELINE.payday]: `昼休み。${LIFT}9階（社員食堂）に上がり、テーブルにいる同期に話しかけよう`,
  'story.work.mistake': `${WORK_FLOOR2.mentor}に話しかけよう`,
  [WORK_TIMELINE.project]: `${WORK_FLOOR2.mentor}に話しかけ、チームの案件を分担しよう`,
  'story.work.usb': '会社ビル2階（業務部）の右側、打ち合わせ机の横に落ちているものを調べよう',
  [WORK_TIMELINE.mentor]: `${WORK_FLOOR2.junior}に話しかけ、仕事を引き継ごう`,
  'story.work.partner': '隣町のカフェで、席にいるアオイに話しかけよう',
  'story.work.newlife': '実家へ帰ろう。アオイと二人の新しい暮らしの話をする',
  'story.work.invoice': `${WORK_FLOOR2.junior}に話しかけ、スマホの「メール」の青葉什器 田中「AO-042 見本棚のご請求」と、「ウェブ」の取引先台帳を一緒に確かめよう`,
  'story.work.invoice-aftermath': 'スマホの「メール」で、青葉什器 田中からの「AO-042 ご入金の確認」を開こう',
  [WORK_TIMELINE.careerReview]: `${WORK_FLOOR2.mentor}と、これからの働き方を話そう`,
  'story.work.job-offer': '隣町のカフェにいる進路の先輩に話しかけ、採用担当からのメール「面談後の内定と勤務条件のご案内」の条件を相談しよう',
};

/** One ordered timeline. Optional aftermath stays immediately after its cause. */
export const WORK_TIMELINE_ORDER = [
  'story.work.first-day', WORK_TIMELINE.onboarding, WORK_TIMELINE.accountSetup, 'story.work.welcome',
  WORK_TIMELINE.firstAssignment, 'story.work.account-sale', 'story.work.account-frozen', WORK_TIMELINE.payday,
  'story.work.mistake', 'story.work.bank-fraud', WORK_TIMELINE.project, 'story.work.usb', 'story.work.account-takeover',
  WORK_TIMELINE.mentor, 'story.work.partner', 'story.work.newlife', 'story.work.invoice', 'story.work.invoice-aftermath',
  WORK_TIMELINE.careerReview, 'story.work.job-offer', WORK_TIMELINE.nextTeam,
] as const;

export function workStage(stage: StoryStage): StoryStage {
  const steps = new Map([...stage.steps, ...WORK_REGISTRATION.steps, ...addedSteps].map(step => [step.eventId, step]));
  return { ...stage,
    steps: WORK_TIMELINE_ORDER.map(id => {
      const step = steps.get(id);
      if (!step) throw new Error(`Missing work timeline step: ${id}`);
      // New saves use their actual company setup; older saves retain the previous cause.
      if (id === 'story.work.account-takeover') {
        const { when: _legacyCondition, ...current } = step;
        return current;
      }
      return step;
    }),
    unlocked: ['配属から数年、仕事と暮らしの節目をひととおり経験した。', '今の町で過ごすことも、自宅のベッドで次の時期へ進むこともできる。'],
    milestone: ['その後も、選んだ職場で仕事を続けた。', 'さらに年月が流れ、次の世代へ教えたり、家族の暮らしを支えたりする時期を迎えた。'],
  };
}

const checkpoints = [
  { before: 'story.work.welcome', ids: [WORK_TIMELINE.onboarding, WORK_TIMELINE.accountSetup] },
  { before: 'story.work.account-sale', ids: [WORK_TIMELINE.firstAssignment] },
  { before: 'story.work.mistake', ids: [WORK_TIMELINE.payday] },
  { before: 'story.work.usb', ids: [WORK_TIMELINE.project] },
  { before: 'story.work.partner', ids: [WORK_TIMELINE.mentor] },
  { before: 'story.work.job-offer', ids: [WORK_TIMELINE.careerReview] },
];

export const WORK_TIMELINE_INSERTIONS: LegacyStepInsertion[] = checkpoints.map(checkpoint => ({
  stageId: 'work', beforeEventId: checkpoint.before, stepIds: checkpoint.ids, sinceRevision: 6,
  featureId: 'work-timeline-v1',
}));

/** Also recognizes later checkpoints when saves were written by another experience revision. */
export function workStepApplies(id: string, story: StorySave, life: Pick<LifeState, 'chose' | 'experienced'>): boolean | undefined {
  const chose = (eventId: string, choiceId: string) => story.choices[eventId] === choiceId || life.chose(eventId, choiceId);
  const recorded = (eventId: string) => Boolean(story.choices[eventId]) || life.experienced(eventId);
  if (id === 'story.work.account-takeover') return recorded(WORK_TIMELINE.accountSetup)
    ? chose(WORK_TIMELINE.accountSetup, 'reuse')
    : chose('story.jh.first-account', 'reuse') && chose('story.hs.leak-notice', 'ignore');
  // A stopped account cannot generate a second, later outgoing-transfer incident.
  if (id === 'story.work.bank-fraud' && chose('story.work.account-sale', 'send') &&
      (recorded('story.work.account-frozen') || story.stepsDone.includes('story.work.account-frozen'))) return false;
  if (id === 'story.later.home' || id === 'story.later.home-loan-denied') {
    // A restored retirement/parent-care save must not go back to a newly applicable housing branch.
    if (['story.later.home', 'story.later.home-loan-denied', 'story.later.parents', 'story.later.retire',
      'story.later.refund-call', 'story.later.reunion'].some(past => story.stepsDone.includes(past) || recorded(past))) return false;
    if (['story.later.father-tools', 'story.later.father-tools.ask', 'story.later.father-tools.inspect',
      'story.later.parents.greeting', 'story.later.parents.father'].some(recorded)) return false;
    const needsFollowup = chose('story.work.account-sale', 'send') && !chose('story.work.account-frozen', 'explain');
    return id === 'story.later.home-loan-denied' ? needsFollowup : !needsFollowup;
  }
  const checkpoint = checkpoints.find(item => item.ids.some(added => added === id));
  // A save made between finding the USB and deciding what to do must stay in that incident.
  if (id === WORK_TIMELINE.project && recorded('story.work.usb.pickup')) return false;
  if (checkpoint && !recorded(id)) {
    const index = WORK_TIMELINE_ORDER.indexOf(checkpoint.before as typeof WORK_TIMELINE_ORDER[number]);
    if (WORK_TIMELINE_ORDER.slice(index).some(past => story.stepsDone.includes(past) || recorded(past))) return false;
    // The original order placed payroll before the welcome party.
    if ((id === WORK_TIMELINE.onboarding || id === WORK_TIMELINE.accountSetup) && recorded('story.work.account-sale')) return false;
  }
  if (id === WORK_TIMELINE.nextTeam && recorded('story.work.job-offer') && !recorded(WORK_TIMELINE.careerReview)) return false;
  return undefined;
}
