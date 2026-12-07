import type { AbilityId, LifeCheckDef } from '../life/types';
import type { WebPage } from '../phone/web/types';

export const UNIV_RECRUITMENT_ADDRESS = 'https://jobs.tonarimachi.example/graduate';
export const UNIV_RECRUITMENT_QUERY = '隣町 就職';

type JobId = 'it' | 'local' | 'service';
interface JobOpening {
  id: JobId;
  employer: string;
  field: string;
  address: string;
  work: string;
  training: string;
  schedule: string;
  story: string;
  abilities: readonly { ability: AbilityId; weight: 'main' | 'supporting' }[];
  route: LifeCheckDef['success'];
}

export const UNIV_JOBS: readonly JobOpening[] = [
  {
    id: 'it', employer: 'まちのシステム工房', field: 'IT・業務支援',
    address: 'https://machino-system.example/jobs',
    work: '施設の予約や在庫の画面を作り、実際に使う人の話を聞きながら改善します。',
    training: '最初の一か月は先輩と組み、問い合わせを分類し、練習用の画面を直します。',
    schedule: '平日中心。隣町の事務所に出勤し、取引先への訪問日があります。',
    story: '先輩社員の話「手順を一つずつ試した人のメモを読んで、予約画面の迷いやすい所を見つけられました。」',
    abilities: [{ ability: 'study', weight: 'main' }, { ability: 'creativity', weight: 'supporting' }],
    route: {
      id: 'it', label: 'まちのシステム工房',
      result: ['まちのシステム工房から採用の連絡が来た。', '最初の担当は、窓口の人と一緒に予約画面を見直す仕事だ。'],
    },
  },
  {
    id: 'local', employer: 'みどり設備', field: '地域の設備・点検',
    address: 'https://midori-setsubi.example/jobs',
    work: '町の建物を巡回し、設備を点検します。受付と連絡を取り、次の作業を決めます。',
    training: '現場で先輩と点検し、帰社後は記録を一緒に見直します。',
    schedule: '平日の日勤中心。点検する建物によって集合場所が変わります。',
    story: '先輩社員の話「記録に前回の数字を添えたおかげで、次の班が小さな変化に気づきました。」',
    abilities: [{ ability: 'living', weight: 'main' }, { ability: 'fitness', weight: 'supporting' }],
    route: {
      id: 'local', label: 'みどり設備',
      result: ['みどり設備から採用の連絡が来た。', '最初は先輩と点検に回り、作業の記録をつける。'],
    },
  },
  {
    id: 'service', employer: 'まちのひろば運営', field: '接客・公共施設の運営',
    address: 'https://hiroba-service.example/jobs',
    work: '交流施設の受付、部屋の予約、催しの準備を担当します。',
    training: '受付と催しの準備を交代で担当し、案内を分かりやすく書き直す練習をします。',
    schedule: '交代制。催しのある土日に働く日があり、平日に休みを取りやすい職場です。',
    story: '先輩社員の話「入口でお客さんの困り事を聞いたら、会場の案内板を置く場所が決まりました。」',
    abilities: [{ ability: 'communication', weight: 'main' }, { ability: 'creativity', weight: 'supporting' }],
    route: {
      id: 'service', label: 'まちのひろば運営',
      result: ['まちのひろば運営から採用の連絡が来た。', 'まず催しの受付に入り、初めて来る人を案内する。'],
    },
  },
];

export const UNIV_CAREER_WEB_PAGES: readonly WebPage[] = [
  {
    address: UNIV_RECRUITMENT_ADDRESS, site: '隣町しごと案内', title: '隣町の就職・転職　合同説明会の求人',
    summary: '仕事の一日、研修、勤務の形を比べられる隣町の会社案内。',
    keywords: ['就職', '就活', '求人', '仕事', '転職', '地域', '合同説明会'],
    paragraphs: [
      '会社ごとに、働く場所、入ってから教わること、休みの取り方が違います。求人票を開き、同じ項目で見比べてください。',
      '合同説明会は隣町大学1階103キャリア支援室で開きます。在学生のほか、専門学校生や、仕事を始めてから次の働き方を考えている方も参加できます。',
      '掲載先の募集以外に、地域の合同募集もあります。受付で仕事内容を聞いてから、研修先を決められます。',
    ],
    links: UNIV_JOBS.map(job => ({ label: `${job.employer}（${job.field}）`, href: job.address })),
  },
  ...UNIV_JOBS.flatMap((job): WebPage[] => {
    const trainingAddress = `${job.address}/orientation`;
    return [
      {
        address: job.address, site: job.employer, title: `${job.employer}の募集（${job.field}）`,
        summary: job.work, keywords: ['隣町', '就職', '就活', '求人', '仕事', '転職', job.field],
        paragraphs: [`仕事内容　${job.work}`, `勤務の形　${job.schedule}`],
        links: [
          { label: '入社後の研修と先輩の話', href: trainingAddress },
          { label: '隣町しごと案内　ほかの求人', href: UNIV_RECRUITMENT_ADDRESS },
        ],
      },
      {
        address: trainingAddress, site: job.employer, title: `${job.employer}　研修と先輩の話`,
        summary: job.training, keywords: [], exactQueries: [],
        paragraphs: [job.training, job.story, '合同説明会では、最初に担当する仕事や一日の流れについて聞けます。'],
        links: [{ label: '募集ページに戻る', href: job.address }],
      },
    ];
  }),
];
