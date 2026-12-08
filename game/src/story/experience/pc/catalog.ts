/** 開発用の確認ページ（pc-preview.html）で開ける、パソコン画面の出来事の一覧。 */
import { renderUnivSharedPc } from './univ-shared-pc';
import { renderWorkAccountSetup } from './work-account-setup';

export interface PcScenario {
  id: string;
  title: string;
  render(container: HTMLElement, choose: (choiceId: string) => void): void;
}

export const PC_SCENARIOS: readonly PcScenario[] = [
  { id: 'univ-shared-pc', title: '大学：共用PC室のパソコン', render: renderUnivSharedPc },
  { id: 'work-account-setup', title: '会社：貸与PCの初回サインイン', render: renderWorkAccountSetup },
];
