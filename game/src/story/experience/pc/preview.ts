/** pc-preview.html 用。?id= で指定した出来事のパソコン画面を開き、選ばれた結果の ID を表示する。 */
import '../../../ui/life-event.css';
import { PC_SCENARIOS } from './catalog';

const links = document.querySelector<HTMLElement>('#links')!;
for (const scenario of PC_SCENARIOS) {
  const a = document.createElement('a');
  a.href = `?id=${scenario.id}`;
  a.textContent = scenario.title;
  a.style.marginRight = '12px';
  links.append(a);
}
const id = new URLSearchParams(location.search).get('id') ?? PC_SCENARIOS[0].id;
const scenario = PC_SCENARIOS.find(item => item.id === id) ?? PC_SCENARIOS[0];
const result = document.querySelector<HTMLElement>('#result')!;
scenario.render(document.querySelector<HTMLElement>('#choice')!, choice => {
  result.textContent = `結果：${choice}`;
  (window as unknown as { pcChoice?: string }).pcChoice = choice;
});
