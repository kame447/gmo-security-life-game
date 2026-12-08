import type { LifeCheckPreview } from '../life';
import { JH_CHECK_ID } from '../story/experience/jh-admissions';

export const LIFE_CHECK_NOTICE = 'この出願の結果は、保存し直しても変わりません。';
export const LIFE_CHECK_RETRY_NOTICE = '再挑戦は、次の受験や募集の機会にできます。';

export const LIFE_ESTIMATE_NOTICE = '合格見込みは、試験を受ける前の見込みです。合否は、試験の答案を提出したときに決まります。';
export const JH_ESTIMATE_LABEL = '試験前の合格見込み';

export function lifeCheckProbabilityLabel(checkId: string): '成功率' | '合格見込み' {
  return checkId === JH_CHECK_ID ? '合格見込み' : '成功率';
}

export function lifeCheckSharedNotice(checkId: string): string {
  return `同じ出願では、どの進路も同じ抽選を使います。違うのは${lifeCheckProbabilityLabel(checkId)}です。`;
}

export function lifeCheckDetails(preview: LifeCheckPreview, label: string = '成功率'): HTMLElement {
  const details = document.createElement('span');
  details.className = 'life-check-details';
  const total = document.createElement('strong');
  total.className = 'life-check-total';
  total.textContent = `${label} ${preview.probability}%`;
  const breakdown = document.createElement('span');
  breakdown.className = 'life-check-breakdown';
  for (const part of preview.contributions) {
    const line = document.createElement('span');
    const label = document.createElement('span');
    label.textContent = part.label;
    const points = document.createElement('span');
    points.textContent = `${part.kind !== 'base' && part.points > 0 ? '+' : ''}${part.points}${part.kind === 'base' ? '%' : ' pt'}`;
    line.append(label, points);
    breakdown.append(line);
  }
  details.append(total, breakdown);
  return details;
}
