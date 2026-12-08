import { UNIV_JOBS } from '../../data/univ-career-web';
import { characterLine, narrationLine } from '../../events/dialog';
import type { LifeState } from '../../events/life-state';
import type { StoryChoiceDef, StoryEventDef } from '../score';
import { highSchoolRoute } from './hs-career';
import type { ExperienceMail } from './registry';
import { UNIV_CAREER } from './univ-career';

type CareerId = (typeof UNIV_JOBS)[number]['id'];
type LiveFields = Pick<StoryEventDef, 'title' | 'intro' | 'prompt' | 'choices'>;
type ChoiceText = Pick<StoryChoiceDef, 'label' | 'result' | 'memory'>;

interface CareerWork {
  work: string;
  flow: string;
  firstTitle: string;
  firstIntro: string;
  firstRequest: string;
  checklist: string;
  checked: string;
  question: string;
  asked: string;
  document: string;
  mistake: string;
  correction: string;
  project: string;
  schedule: string;
  records: string;
  finished: string;
}

const CAREER_WORK: Record<CareerId, CareerWork> = {
  it: {
    work: '施設の予約画面の改善',
    flow: '窓口の人から困り事を聞き、画面を直し、練習用の環境で確かめてから利用者に確認してもらう',
    firstTitle: '初めての予約画面の改善',
    firstIntro: '窓口の人への聞き取りと画面の練習を重ね、予約画面の小さな改善を任された。',
    firstRequest: '来週の水曜から使う予約画面だよ。一日12枠の空き状況が分かるように、まず練習用の画面で直してみよう。',
    checklist: '予約枠・表示条件・利用日を確認表にまとめる',
    checked: '窓口からの依頼と画面の表示を一項目ずつ照合した。先輩と試してから窓口の人にも見てもらい、確認を受けて切り替えた。',
    question: '窓口の人に、利用者が迷う場面を聞く',
    asked: '空いている時間を探しにくいと分かり、予約枠の並べ方を先輩と直した。窓口の人と練習用の画面を確かめ、確認を受けて切り替えた。',
    document: '予約画面の設定表',
    mistake: '送った設定表は予約の上限が「24人」になっているね。依頼書では「42人」だよ。施設は明日の受付に、この設定を使う予定なんだ。',
    correction: '依頼書の42人と画面の設定を突き合わせ、先輩と動作も確認してから、訂正した設定表を窓口へ送った。',
    project: '複数の施設で使う予約画面を、同じ日に更新する案件',
    schedule: '施設ごとの確認日と切り替え日を調整する',
    records: '施設ごとの要望と確認結果を整理する',
    finished: '施設ごとの確認を終え、予定した画面の更新を完了した',
  },
  local: {
    work: '町の建物の設備点検',
    flow: '点検の台帳を確かめ、先輩と現場を回り、帰社後に記録を見直して次の作業を相談する',
    firstTitle: '初めての点検記録',
    firstIntro: '先輩との巡回を重ね、初めて一つの建物の点検記録をまとめる担当になった。',
    firstRequest: '来週の水曜に、建物内の設備12台を一緒に点検するよ。台帳と前回の記録を整理して、現場へ持っていく準備をしよう。',
    checklist: '設備番号・前回の記録・点検日を確認表にまとめる',
    checked: '台帳と前回の記録を照合し、先輩と確認表を見直した。当日は一緒に設備を回り、帰社後に今回の点検記録をまとめた。',
    question: '建物の担当者に、点検できる時間帯を聞く',
    asked: '利用者の少ない時間帯を聞き、巡回の順を先輩と調整した。当日は一緒に点検し、帰社後に結果と次回への申し送りを残した。',
    document: '設備の点検計画',
    mistake: '送った点検計画は対象が「24台」になっているね。台帳では「42台」だよ。建物の担当者は明日、この計画で立ち会いの準備をする予定なんだ。',
    correction: '台帳の42台と対象の設備番号を突き合わせ、先輩と巡回の予定を確かめてから、訂正した計画を建物の担当者へ送った。',
    project: '複数の建物を順に回る定期点検の案件',
    schedule: '建物の担当者と巡回日を調整する',
    records: '建物ごとの台帳と点検記録を整理する',
    finished: '予定した建物の点検を終え、必要な申し送りを担当者へ渡した',
  },
  service: {
    work: '交流施設の受付と催しの運営',
    flow: '施設の予約と利用者の希望を聞き、会場や案内を準備し、当日の受付をチームで担当する',
    firstTitle: '初めての催しの受付準備',
    firstIntro: '先輩と受付や会場の準備を重ね、初めて小さな催しの受付準備を任された。',
    firstRequest: '来週の水曜に、12人が参加する催しがあるよ。予約内容と必要な備品を整理して、受付の案内を一緒に準備しよう。',
    checklist: '予約人数・会場・開始時刻を確認表にまとめる',
    checked: '予約票と会場の予定を照合し、先輩と案内を見直した。当日は受付に入り、確認表で予約と来場者を確かめながら案内した。',
    question: '主催者に、来場者が迷いそうな場所を聞く',
    asked: '初めて来る人が多いと分かり、入口から受付までの案内を先輩と準備した。当日は入口にも立ち、会場まで迷わず来られるか確かめた。',
    document: '催しの受付準備表',
    mistake: '主催者へ送った準備表は参加人数が「24人」になっているね。予約票では「42人」だよ。明日、この人数で会場と配布物を準備する予定なんだ。',
    correction: '予約票の42人と会場の定員を突き合わせ、先輩と必要な備品を確認してから、訂正した準備表を主催者へ送った。',
    project: '複数の会場で同じ日に開く地域の催し',
    schedule: '主催者と会場ごとの準備日を調整する',
    records: '会場ごとの予約と案内を整理する',
    finished: '当日の受付と会場案内を分担し、催しを終えた',
  },
};

/** A submitted application alone must never become an employer. */
export function acceptedWorkCareer(life: Pick<LifeState, 'checkResult'>): (typeof UNIV_JOBS)[number] | undefined {
  const result = life.checkResult(UNIV_CAREER.check, 2) ?? life.checkResult(UNIV_CAREER.check);
  return result?.succeeded ? UNIV_JOBS.find(job => job.id === result.routeId) : undefined;
}

/** Notifications are shared across careers, while the conversation names the actual task. */
export function workCareerMail(mail: ExperienceMail): ExperienceMail {
  if (mail.at.stageId !== 'work') return mail;
  if (mail.at.stepIds.includes('story.work.first-assignment')) return { ...mail, subject: '配属2週間・初めての担当仕事' };
  if (mail.at.stepIds.includes('story.work.mistake') && mail.subject.includes('見積書')) {
    return { ...mail, subject: '担当業務のミス' };
  }
  return mail;
}

const eventIds = new Set([
  'story.work.first-day', 'story.work.onboarding', 'story.work.first-assignment',
  'story.work.mistake', 'story.work.project', 'story.work.mentor',
]);

function careerChoices(event: StoryEventDef, career: CareerId, text: Record<string, ChoiceText>): StoryChoiceDef[] {
  return Object.entries(text).flatMap(([id, words]) => {
    const original = event.choices?.find(choice => choice.id === id);
    if (!original) return [];
    return [{ ...original, ...words, id: `${career}-${id}`,
      effects: original.effects?.map(effect => 'reason' in effect
        ? { ...effect, reason: words.memory ?? effect.reason } : effect) }];
  });
}

function careerFields(event: StoryEventDef, career: (typeof UNIV_JOBS)[number]): Partial<LiveFields> {
  const work = CAREER_WORK[career.id];
  const choices = (text: Record<string, ChoiceText>) => careerChoices(event, career.id, text);
  switch (event.id) {
    case 'story.work.first-day':
      return {
        intro: [
          narrationLine(`${career.employer}に入社し、担当の研修が始まった。2階の事務所で、これから一緒に働く先輩に挨拶した。`),
          `${work.work}を担当するよ。${work.flow}のが、私たちの仕事の流れなんだ。`,
          '事務所は資料の準備や打ち合わせに使う。現場へ出る日も、分からないことは一緒に確かめていこう。',
        ],
        prompt: '先輩と、担当の仕事をどう確かめる？',
        choices: choices({
          ask: { label: '先輩と席を回り、担当と仕事の流れを聞く',
            result: [`${work.flow}。先輩と一つの例を見ながら流れを追った。`, '同僚に挨拶し、相談する相手と資料を保管する場所をメモした。'],
            memory: `${career.employer}で、先輩と${work.work}の進め方を確かめた。` },
          self: { label: '担当表と手順書を読み、関わる人に挨拶する',
            result: [`${work.work}の担当表と手順書に付箋をつけ、それぞれの席で挨拶した。確認を頼む相手や資料の場所は先輩にも聞いた。`],
            memory: `${career.employer}で、担当の手順書を読み、先輩へ質問した。` },
        }),
      };
    case 'story.work.onboarding':
      return {
        intro: [narrationLine('配属初日の午前。先輩と、担当する仕事と社内の手続きを整理した。'),
          `${work.work}の相談は、まず私へ。備品を頼むときも担当を分けて確認し、支払いの処理は経理へ引き継ぐよ。`,
          '給与の登録先は社内ポータル。本人名義の口座情報を登録するか、登録済みの内容を確認してね。通帳やカードの現物は会社へ渡さないよ。'],
        prompt: '給与の登録先と内容を、どう確かめる？',
        choices: choices({
          contacts: { label: '社内の人事連絡先で、登録先を確かめる',
            result: ['先輩と一緒に人事・経理・情報システムの社内連絡先を確認した。給与口座の内容も正規のポータルで確かめた。'],
            memory: `${career.employer}で、仕事の役割と正規の給与手続きを先輩と確かめた。` },
          manual: { label: '手順書を見ながら、給与口座の登録内容を照合する',
            result: [`${work.work}の流れと、備品の支払いを経理へ引き継ぐ手順をメモした。給与口座も正規のポータルで確認した。`],
            memory: `${career.employer}で、担当の仕事と給与手続きをメモにまとめた。` },
        }),
      };
    case 'story.work.first-assignment':
      return {
        title: `配属2週間・${work.firstTitle}`,
        intro: [narrationLine(`歓迎会から2週間。${work.firstIntro}`), work.firstRequest],
        prompt: '最初の担当の仕事を、どう準備する？',
        choices: choices({
          checklist: { label: work.checklist, result: [work.checked],
            memory: `${career.employer}で、最初の仕事を確認表にまとめ、先輩と確かめて進めた。` },
          'ask-client': { label: work.question, result: [work.asked],
            memory: `${career.employer}で、相手の都合や困り事を聞き、最初の仕事を先輩と進めた。` },
        }),
      };
    case 'story.work.mistake':
      return {
        title: `配属2か月・${work.document}の訂正`,
        intro: [narrationLine(`配属から2か月。${work.work}をチームで進める中、先輩と送付した資料を見直している。`),
          work.mistake, '相手への連絡と、正しい内容の用意がいるね。どこから手をつけようか？'],
        prompt: `${work.document}の誤りにどう対応する？`,
        choices: choices({
          report: { label: '先輩と担当を分け、相手への連絡を先にする',
            result: [characterLine('私から相手に、さっきの資料をいったん使わないよう連絡するね。元の記録と突き合わせて、正しい内容を確かめてくれる？'),
              work.correction, characterLine('次も送る前に声をかけてね。急いでいるときこそ、一緒に確認しよう。')],
            memory: `${work.document}の誤りを、先輩と連絡・訂正に分担して対応した。` },
          hide: { label: '資料を一人で作り直してから連絡する',
            result: ['新しい資料を作っている間に、相手から数字が合わないと問い合わせが来た。',
              '先輩がすぐ相手に折り返し、自分は元の記録を持って先輩と内容を確認した。',
              work.correction, characterLine('次は調べている途中でも、まず相談してね。連絡と確認は手分けできるから。')],
            memory: `${work.document}を一人で直そうとして連絡が遅れ、その後は先輩と訂正した。` },
        }),
      };
    case 'story.work.project':
      return {
        intro: [narrationLine(`${work.work}を重ね、配属1年目の終わりが近づいた。今度はチームで大きな案件を担当する。席を回って、各担当の進み具合も聞いた。`),
          `今回は${work.project}だよ。二つ目の担当の分が、遅れそうだと聞いたね。`,
          '先方への相談も、資料を整えることも、どちらも手間はかかるよ。自分の考えを聞かせてくれる？'],
        choices: choices({
          schedule: { label: `二つ目の担当の遅れを受け、${work.schedule}`,
            result: [`遅れそうな分を早めに相談し、予定を調整した。数週間後、${work.finished}。2階の打ち合わせ席で報告会を開いた。`],
            memory: `${career.employer}の1年目の案件で、担当者の予定を調整して仕事を仕上げた。` },
          records: { label: `二つ目の担当の遅れも含め、${work.records}`,
            result: [`遅れの分も含め、担当ごとに資料をまとめ、変更した箇所を皆が確かめられるようにした。数週間後、${work.finished}。2階の打ち合わせ席で報告会を開いた。`],
            memory: `${career.employer}の1年目の案件で、確認と引き継ぎに使える資料を作った。` },
        }),
      };
    case 'story.work.mentor':
      return {
        intro: [narrationLine(`配属から3年。${work.work}を、チームに加わった後輩へ教えることになった。`),
          '今日からよろしくお願いします。まず、どこで誰に確認するのかを教えてもらえますか？',
          narrationLine('担当の仕事に加え、月末には備品の請求も確認する。自分が内容を確かめ、承認は上司へ、送金は経理へ引き継ぐ。')],
        choices: choices({
          together: { label: '一件を一緒に進め、確認する順を見せる',
            result: [`${work.flow}。一件を一緒に進め、迷ったときは途中でも相談してよいと伝えた。`],
            memory: `${career.employer}の後輩と一件の仕事を進め、途中でも相談できる関係を作った。` },
          guide: { label: '手順書を読み合わせ、相談の時間を決める',
            result: [`${work.work}の手順書に後輩の疑問を書き込み、毎日の短い相談時間を決めた。担当者と資料の場所も追記した。`],
            memory: `${career.employer}の後輩と手順書を読み合わせ、定期的に相談する時間を作った。` },
        }),
      };
    default: return {};
  }
}

/** Keep old choice IDs and memories available for every previously saved career. */
export function workCareerEvaluationEvents(events: readonly StoryEventDef[]): StoryEventDef[] {
  return events.map(event => {
    if (!eventIds.has(event.id)) return event;
    const old = event.choices ?? [];
    const added = UNIV_JOBS.flatMap(career => careerFields(event, career).choices ?? []);
    return { ...event, choices: [...old, ...added.filter(choice => !old.some(saved => saved.id === choice.id))] };
  });
}

/** Read the successful application when dialogue opens, including after loading a save. */
export function bindWorkCareerHistory(events: readonly StoryEventDef[], life: LifeState): StoryEventDef[] {
  return events.map(event => {
    if (!eventIds.has(event.id)) return event;
    const current = () => {
      const career = acceptedWorkCareer(life);
      if (career) return careerFields(event, career);
      if (event.id === 'story.work.first-day' && ([UNIV_CAREER.review, UNIV_CAREER.retry, UNIV_CAREER.alternative]
        .some(id => life.chose(id, 'regional')) || life.chose(UNIV_CAREER.alternative, 'placement'))) return {
        intro: [narrationLine('地域の合同募集で決まった職場で、窓口の案内などの基礎研修を終えた。次は注文の受付から担当できるよう、2階の業務チームに加わる。'),
          '研修で覚えた聞き取りを使いながら、取引先の注文を確認していこう。見積書や納品の予定も、最初は一緒にまとめるよ。',
          'まずは一緒に働く人と資料の場所を紹介するね。困ったときの相談先も確認しよう。'],
      };
      if (event.id === 'story.work.first-day' && highSchoolRoute(life) === 'employment') return {
        intro: [narrationLine('地域の店で接客や売り場の仕事を続け、数年が過ぎた。次は店の運営会社の本部で新しい担当に進むことになり、2階の事務所へ来た。'),
          'これまで売り場で見てきたことも役に立つよ。このチームでは、店舗からの注文を整理し、取引先への見積もりや納品の予定を確かめるんだ。',
          'まずは資料の場所と相談する相手を確認しよう。新しい担当の仕事は、私と一緒に進めていこうね。'],
      };
      return {};
    };
    return { ...event,
      get title() { return current().title ?? event.title; },
      get intro() { return current().intro ?? event.intro; },
      get prompt() { return current().prompt ?? event.prompt; },
      get choices() { return current().choices ?? event.choices; },
    };
  });
}
