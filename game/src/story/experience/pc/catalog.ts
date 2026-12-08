/** 開発用の確認ページ（pc-preview.html）で開ける、パソコン画面の出来事の一覧。 */
import { renderUnivSharedPc } from './univ-shared-pc';
import { renderWorkAccountSetup } from './work-account-setup';
import { renderUnivTicket } from './univ-ticket';
import { renderUnivRansom } from './univ-ransom';
import { renderUnivFootprint } from '../phone/univ-footprint';
import { renderWorkTakeover, renderWorkUsb } from './work-office';
import { renderWorkInvoice, renderWorkInvoiceAftermath } from './work-invoice';
import { renderWorkOffer } from '../phone/work-offer';
import { renderWorkAccountFrozen, renderWorkAccountSale, renderWorkBankFraud } from '../phone/work-money';
import { renderUnivPhishing } from '../phone/univ-phishing';
import { renderUnivCardFraud } from '../phone/univ-card-fraud';
import { renderUnivSecretQuestion, renderUnivSharedPcAftermath } from '../phone/univ-sns-takeover';

export interface PcScenario {
  id: string;
  title: string;
  render(container: HTMLElement, choose: (choiceId: string) => void): void;
}

export const PC_SCENARIOS: readonly PcScenario[] = [
  { id: 'univ-shared-pc', title: '大学：共用PC室のパソコン', render: renderUnivSharedPc },
  { id: 'univ-phishing', title: '大学：カード会社からのメール（スマホ）', render: renderUnivPhishing },
  { id: 'univ-card-fraud', title: '大学：身に覚えのない請求（スマホ）', render: renderUnivCardFraud },
  { id: 'univ-secret-question', title: '大学：奪われたSNS（スマホ）', render: renderUnivSecretQuestion },
  { id: 'univ-shared-pc-aftermath', title: '大学：勝手な投稿（スマホ）', render: renderUnivSharedPcAftermath },
  { id: 'univ-ticket', title: '大学：チケットサイトの確認（PC）', render: renderUnivTicket },
  { id: 'univ-ransom', title: '大学：開けなくなったファイル（PC）', render: renderUnivRansom },
  { id: 'univ-footprint', title: '大学：公開された昔の写真（スマホ）', render: renderUnivFootprint },
  { id: 'work-account-setup', title: '会社：貸与PCの初回サインイン', render: renderWorkAccountSetup },
  { id: 'work-usb', title: '会社：拾ったUSBメモリ（PC）', render: renderWorkUsb },
  { id: 'work-takeover', title: '会社：アカウントへの不正ログイン（PC）', render: renderWorkTakeover },
  { id: 'work-invoice', title: '会社：振込先の変更（PC）', render: renderWorkInvoice },
  { id: 'work-invoice-aftermath', title: '会社：だまし取られたお金（PC）', render: (c, choose) => renderWorkInvoiceAftermath(c, choose, ['share', 'delay']) },
  { id: 'work-offer', title: '会社：内定の条件と返事（スマホ）', render: renderWorkOffer },
  { id: 'work-account-sale', title: '会社：給与口座の手続き（スマホ）', render: renderWorkAccountSale },
  { id: 'work-account-frozen', title: '会社：口座の取引を確かめる（スマホ）', render: renderWorkAccountFrozen },
  { id: 'work-bank-fraud', title: '会社：口座からの不正送金（スマホ）', render: (c, choose) => renderWorkBankFraud(c, choose, ['delay-review', 'stop-report']) },
];
