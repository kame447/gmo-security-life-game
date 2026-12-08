import { DEFAULT_APPEARANCE, type PlayerAppearance } from '../../core/appearance';
import type { PendingLifeChoice } from '../../events/director';
import type { LifeState } from '../../events/life-state';
import { ISO_SCENE_SIZE, Scene } from '../../scenes/isometric-art';
import { HS_CAREER_ALTERNATE, HS_CAREER_CHECK, HS_CAREER_RETRY } from './hs-career';
import { HS_CAREER_ALTERNATIVES, HS_CAREER_EXAM_ID, HS_CAREER_RETRY_EXAM_ID } from './hs-career-flow';

type CareerLife = Pick<LifeState, 'chose' | 'experienced'>;
type Answer = { id: string; label: string; explanation: string };
interface ExamTask {
  room: string;
  title: string;
  evidence: string[];
  question: string;
  answers: Answer[];
  review: string;
  submit: string;
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
};
const button = (label: string, run: () => void, className = 'evidence-settings') => {
  const node = make('button', label, className);
  node.type = 'button';
  node.addEventListener('click', run);
  return node;
};

/** All routes use a short, visible piece of the selection. Saved preparation still determines the full result. */
export function highSchoolExamTask(applicationId: string, life: CareerLife): ExamTask | undefined {
  const written = { room: '大学の試験室', submit: '答案を提出する',
    review: '資料と自分の回答を照らし合わせよう。選考結果は、この一問だけでなく、高校で身につけた力や準備を合わせて後日届く。' };
  switch (applicationId) {
    case 'apply-info': return { ...written, title: '資料を読み、比べ方を考える',
      evidence: ['通学路Aの所要時間：28分、30分、32分。', '通学路Bの所要時間：20分、40分、45分。'],
      question: '遅刻を避けたい人に説明するなら、何を根拠にする？',
      answers: [
        { id: 'range', label: 'Aの所要時間は28〜32分に収まっている',
          explanation: '3回分の記録では、Aの時間の変動が小さい。今後も同じとは限らないので、余裕を持って出発することも伝える。' },
        { id: 'average', label: 'Aは平均30分、Bは平均35分だった',
          explanation: 'Aは(28＋30＋32)÷3＝30分、Bは(20＋40＋45)÷3＝35分。平均だけでは遅れる日を見落とすので、最大の時間も併記する。' },
      ] };
    case 'apply-econ': return { ...written, title: 'お店の記録から説明を組み立てる',
      evidence: ['お菓子を1個200円で30個売った。', '仕入れは1個120円。ほかの費用は、この資料には含めない。'],
      question: '売上と、仕入れ代を引いた残りをどう確かめる？',
      answers: [
        { id: 'total', label: '全体の売上から全体の仕入れ代を引く',
          explanation: '売上は200×30＝6,000円。仕入れ代は120×30＝3,600円。差額は2,400円になる。' },
        { id: 'unit', label: '1個あたりの差額に個数をかける',
          explanation: '1個あたり200−120＝80円。80×30＝2,400円になる。これは家賃などをまだ引いていない金額だ。' },
      ] };
    case 'apply-edu': return { ...written, title: '相手に伝わる説明を考える',
      evidence: ['学習会で「1/2と1/3を足すと2/5？」と聞かれた。', '同じ大きさの紙と、図を描けるボードがある。'],
      question: 'まず、どのように確かめてもらう？',
      answers: [
        { id: 'picture', label: '同じ大きさの紙を6等分して、一緒に数える',
          explanation: '半分は6個のうち3個、3分の1は2個。同じ大きさの区切りで合わせると5個、つまり5/6になる。' },
        { id: 'explain', label: '何を2つと数えたのかを聞き、図で比べる',
          explanation: '半分の1つと3分の1の1つでは大きさが違う。考えを聞いてから区切りをそろえ、5/6になることを一緒に確認する。' },
      ] };
    case 'vocational': return { room: '専門学校の課題説明室', title: 'その場で案内の説明メモを作る',
      evidence: [life.experienced('story.hs.festival-materials')
        ? '高校の文化祭で案内板を作った経験を思い出した。今日は、その経験を使って新しい案内を考える。'
        : '会場にある紙を使い、新しい案内の説明メモを作る。完成した作品の持参は求められていない。',
      '課題：初めて来る人が迷わず展示室へ進める案内。必要な情報は「展示室」「右へ」「2階」。'],
      question: '最初に目に入る情報をどう並べる？',
      answers: [
        { id: 'destination', label: '「展示室」を大きく書き、その下に「右へ・2階」',
          explanation: '展示室を探している人が見つけやすい順序にした。次に進む方向と階を、そのすぐ下にまとめて伝える。' },
        { id: 'direction', label: '大きな右矢印と「2階」、横に「展示室」',
          explanation: '曲がり角で進む方向をすぐ判断できる順序にした。矢印だけにならないよう、目的地の名前も添える。' },
      ], review: '選んだ配置で説明メモができた。なぜこの順序にしたかを、面接担当者に伝えよう。', submit: '説明を終える' };
    case 'employment': return { room: '地域の店の面接室', title: '経験と、働く前に聞きたいことをまとめる',
      evidence: [life.experienced('story.hs.part-time')
        ? '面接担当者「アルバイトで、分からないことをどう確かめましたか？」'
        : '面接担当者「学校生活で人と協力したとき、どんなことを大切にしましたか？」',
      '仕事は、売り場の準備と接客。最初は先輩と一緒に覚えていく。'],
      question: '自分の考えと、仕事についての質問を組み合わせよう',
      answers: [
        { id: 'ask', label: '分からない点は確認する。研修中は誰に相談できる？',
          explanation: '分からないまま作業を進めず、確認して覚えたいと伝えた。担当者から、研修中は同じシフトの先輩が相談役になると聞いた。' },
        { id: 'share', label: '役割を分けて協力する。一日の担当はどう決める？',
          explanation: '周囲と担当を確かめて協力したいと伝えた。担当者から、出勤時に店長と先輩が仕事の順序と役割を共有すると聞いた。' },
      ], review: '自分の考えだけでなく、仕事について聞きたいことも整理できた。この内容で面接担当者に伝えよう。', submit: '説明を終える' };
    default: return undefined;
  }
}

function examRoom(applicationId: string, appearance: PlayerAppearance): HTMLElement {
  const figure = make('figure', '', 'evidence-trip-post');
  const canvas = make('canvas');
  canvas.width = ISO_SCENE_SIZE.width;
  canvas.height = ISO_SCENE_SIZE.height;
  canvas.setAttribute('aria-label', applicationId.startsWith('apply-') ? '応募先の試験室の机と答案' : '応募先の説明・面接用の机');
  const context = canvas.getContext?.('2d');
  if (context) {
    const scene = new Scene(context, { shot: 0, progress: 0, appearance, stage: 'high-school' }, 'class', '#e5dfc9');
    scene.furniture('window', 16, 0, 32, 4);
    if (applicationId.startsWith('apply-')) {
      for (const x of [34, 78]) {
        scene.furniture('sdesk', x, 42, 24, 16);
        scene.furniture('chair-wood', x + 4, 64, 16, 16, 'up');
      }
      scene.player(46, 74, 'up', 'seated');
      scene.npc('teacher', 'exam-supervisor', 80, 20, 'down');
    } else {
      scene.furniture('table', 42, 32, 48, 28);
      scene.furniture('chair-wood', 54, 64, 16, 16, 'up');
      scene.player(62, 74, 'up', 'seated');
      scene.npc('teacher', 'career-examiner', 62, 18, 'down');
    }
    scene.art('career-exam-sheet', 49, 45, 12, 9, 15, p => {
      p.box(0, 0, 12, 9, 14, 1, '#fff8e5');
      for (let n = 0; n < 3; n++) p.line([2, 2 + n * 2, 15], [10, 2 + n * 2, 15], '#536571');
    });
    scene.finish();
  }
  figure.append(canvas);
  return figure;
}

function renderExamination(pending: PendingLifeChoice, choose: (id: string) => void, life: CareerLife,
  appearance: PlayerAppearance): HTMLElement | undefined {
  const submittedId = pending.event.id === HS_CAREER_RETRY_EXAM_ID ? HS_CAREER_RETRY : HS_CAREER_CHECK;
  const application = pending.event.choices?.find(choice => life.chose(submittedId, choice.id) && highSchoolExamTask(choice.id, life));
  if (!application) return;
  const task = highSchoolExamTask(application.id, life)!;
  const view = make('section', '', 'evidence-composer evidence-career-exam');
  let answer: Answer | undefined;
  let done = false;
  const commit = (id: string) => {
    if (done) return;
    done = true;
    choose(id);
  };
  const taskView = () => {
    if (done) return;
    view.dataset.careerStage = 'task';
    view.replaceChildren(make('h2', task.title));
    const evidence = make('section', '', 'evidence-career-source');
    evidence.append(make('h3', application.id === 'employment' ? '面接担当者とのやりとり' : '手元の資料'));
    for (const line of task.evidence) evidence.append(make('p', line));
    view.append(evidence, make('p', task.question));
    const choices = make('div');
    const reviewButton = button('回答を見直す', () => { if (answer) reviewView(); }, 'evidence-submit');
    reviewButton.disabled = !answer;
    const answerButtons = task.answers.map(item => {
      const option = button(item.label, () => {
        if (done) return;
        answer = item;
        for (const other of answerButtons) other.setAttribute('aria-pressed', String(other.dataset.answerId === item.id));
        reviewButton.disabled = false;
      });
      option.dataset.answerId = item.id;
      option.setAttribute('aria-pressed', String(answer?.id === item.id));
      return option;
    });
    choices.append(...answerButtons);
    view.append(choices, reviewButton);
  };
  const reviewView = () => {
    if (!answer || done) return;
    view.dataset.careerStage = 'review';
    view.replaceChildren(make('h2', '提出前の見直し'), make('p', task.review), make('h3', '自分の回答'),
      make('p', answer.label), make('p', answer.explanation, 'evidence-career-answer'));
    if (application.id === 'vocational') {
      const memo = make('div', answer.id === 'destination' ? '展示室\n右へ → 2階' : '→ 2階\n展示室', 'evidence-career-memo');
      memo.style.whiteSpace = 'pre-line';
      view.append(memo);
    }
    const submit = button(task.submit, () => commit(application.id), 'evidence-submit');
    submit.dataset.choiceId = application.id;
    view.append(button('回答に戻る', taskView), submit);
  };
  view.dataset.careerStage = 'arrival';
  view.append(make('h2', task.room), examRoom(application.id, appearance),
    make('p', '進路相談室での確認を終え、応募先に到着した。受付で名前を伝え、指定された席へ向かう。'),
    make('p', application.label.split('：')[0]), button('会場に入る', taskView, 'evidence-submit'));
  if (pending.event.choices?.some(choice => choice.id === 'prepare-later')) {
    const belongings = make('p');
    belongings.setAttribute('role', 'status');
    view.append(button('受付で持ち物を確認する', () => {
      belongings.textContent = '受付で案内と持ち物を照らし合わせた。筆記用具と提出するものがそろっている。指定された席へ進もう。';
    }), belongings);
  }
  return view;
}

function renderAlternatives(pending: PendingLifeChoice, choose: (id: string) => void): HTMLElement {
  const view = make('section', '', 'evidence-composer evidence-career-alternatives');
  const candidates = HS_CAREER_ALTERNATIVES.filter(candidate => pending.event.choices?.some(choice => choice.id === candidate.choiceId));
  let done = false;
  const commit = (id: string) => {
    if (done) return;
    done = true;
    choose(id);
  };
  const compare = () => {
    if (done) return;
    view.dataset.careerStage = 'compare';
    view.replaceChildren(make('h2', '春からの一日を比べる'),
      make('p', '担任が受け入れ先へ確認した候補。必要な申込書を出したあと、先方の書類確認と通知を待つ。'));
    for (const candidate of candidates) {
      const card = make('section', '', 'evidence-career-source');
      const detail = button('この候補を詳しく見る', () => confirm(candidate));
      detail.dataset.careerCandidate = candidate.choiceId;
      card.append(make('h3', candidate.name), make('p', candidate.daily), make('p', candidate.support), detail);
      view.append(card);
    }
    if (pending.event.choices?.some(choice => choice.id === 'prepare-later')) {
      view.append(button('もう少し考える', () => commit('prepare-later')));
    }
  };
  const confirm = (candidate: typeof HS_CAREER_ALTERNATIVES[number]) => {
    if (done) return;
    view.dataset.careerStage = 'confirm';
    const submit = button('内容を確認して申し込む', () => commit(candidate.choiceId), 'evidence-submit');
    submit.dataset.choiceId = candidate.choiceId;
    view.replaceChildren(make('h2', candidate.name), make('h3', '毎日の内容'), make('p', candidate.daily),
      make('h3', '最初の支えと予定'), make('p', candidate.support), make('p', candidate.firstDay),
      make('h3', '受け入れ条件'),
      make('p', '担任と記入した申込書を提出する。追加の試験はなく、先方の書類確認後に受け入れの通知が届く。'),
      button('候補の比較に戻る', compare), submit);
  };
  compare();
  return view;
}

export function renderHighSchoolCareerChoice(pending: PendingLifeChoice, choose: (id: string) => void,
  life: CareerLife, appearance: PlayerAppearance = DEFAULT_APPEARANCE): HTMLElement | undefined {
  if (pending.event.id === HS_CAREER_EXAM_ID || pending.event.id === HS_CAREER_RETRY_EXAM_ID) {
    return renderExamination(pending, choose, life, appearance);
  }
  if (pending.event.id === HS_CAREER_ALTERNATE) return renderAlternatives(pending, choose);
}
