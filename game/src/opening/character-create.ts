import type { CharacterCreation } from '../app/start-mode';
import { DEFAULT_APPEARANCE, type PlayerAppearance } from '../core/appearance';
import { ABILITY_LABELS, DEFAULT_LIFE_PROFILE, PERSONALITY_IDS, describePersonality,
  type AbilityId, type GenderId, type PersonalityId } from '../life';
import { projectedPlayerSprite } from '../render/people/isometric';
import { PLAYER_NAME_FALLBACK, PLAYER_NAME_MAX_LENGTH, sanitizePlayerName } from '../core/player-name';
import './character-create.css';

type Gender = Exclude<GenderId, 'unspecified'>;
type Step = 'name' | 'gender' | 'personality' | 'confirm';
const STEPS: readonly Step[] = ['name', 'gender', 'personality', 'confirm'];

const GENDERS = {
  male: { label: '男の子', appearance: DEFAULT_APPEARANCE },
  female: { label: '女の子', appearance: { ...DEFAULT_APPEARANCE, silhouette: 'type-b', hairStyle: 'bob' } },
} satisfies Record<Gender, { label: string; appearance: PlayerAppearance }>;

const STEP_HEADINGS: Record<Step, string> = { name: '名前を決める', gender: '性別を選ぶ', personality: '性格を選ぶ', confirm: '主人公を確認する' };
const ABILITIES = Object.keys(ABILITY_LABELS) as AbilityId[];
const neutral = describePersonality(DEFAULT_LIFE_PROFILE.personality);
const signed = new Intl.NumberFormat('ja-JP', { signDisplay: 'exceptZero' });
const percent = new Intl.NumberFormat('ja-JP', { style: 'percent', maximumFractionDigits: 1 });

function radio<T extends string>(name: string, id: T, label: string, selected: T, select: (id: T) => void): HTMLLabelElement {
  const option = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = name;
  input.value = id;
  input.checked = id === selected;
  input.addEventListener('change', () => { if (input.checked) select(id); });
  option.append(input, label);
  return option;
}

function button(label: string, click: () => void): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.addEventListener('click', click);
  return element;
}

function abilityTable(personality: PersonalityId): HTMLTableElement {
  const { initialAbilities, growthMultipliers } = describePersonality(personality);
  const table = document.createElement('table');
  const headings = table.createTHead().insertRow();
  for (const label of ['能力', '初期値', '成長率']) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = label;
    headings.append(cell);
  }
  const body = table.createTBody();
  for (const ability of ABILITIES) {
    const row = body.insertRow();
    const label = document.createElement('th');
    label.scope = 'row';
    label.textContent = ABILITY_LABELS[ability];
    row.append(label);
    const initial = initialAbilities[ability];
    const difference = initial - neutral.initialAbilities[ability];
    row.insertCell().textContent = difference ? `${initial} (${signed.format(difference)})` : String(initial);
    row.insertCell().textContent = percent.format(growthMultipliers[ability]);
  }
  return table;
}

export function createCharacterDialog(confirm: (character: CharacterCreation) => boolean): { open(): void } {
  let step: Step = 'name';
  let name = '';
  let gender: Gender = 'male';
  let personality = DEFAULT_LIFE_PROFILE.personality;

  const dialog = document.createElement('dialog');
  dialog.id = 'character-create';
  dialog.className = 'character-create';
  const header = document.createElement('header');
  const heading = document.createElement('h1');
  heading.id = 'character-create-heading';
  heading.tabIndex = -1;
  dialog.setAttribute('aria-labelledby', heading.id);
  header.append(heading);

  const body = document.createElement('div');
  body.className = 'character-create__body';
  const preview = document.createElement('figure');
  preview.className = 'character-create__preview';
  const canvas = document.createElement('canvas');
  canvas.width = 36;
  canvas.height = 40;
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('2d')!;
  const caption = document.createElement('figcaption');
  caption.textContent = '序章の見た目';
  preview.append(canvas, caption);
  const content = document.createElement('div');
  body.append(preview, content);

  const footer = document.createElement('footer');
  footer.className = 'character-create__footer';
  const title = button('タイトルへ戻る', () => dialog.close());
  const previous = button('もどる', goBack);
  const next = button('つぎへ', () => show(STEPS[STEPS.indexOf(step) + 1] ?? 'confirm'));
  const start = button('この主人公ではじめる', () => {
    if (confirm({ profile: { gender, personality }, appearance: { ...GENDERS[gender].appearance }, name: sanitizePlayerName(name) })) dialog.close();
  });
  next.classList.add('character-create__primary');
  start.classList.add('character-create__primary');
  dialog.append(header, body, footer);
  document.body.append(dialog);

  function drawPreview(): void {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingEnabled = false;
    const sprite = projectedPlayerSprite(GENDERS[gender].appearance,
      { heading: 'sw', action: 'idle', frame: 0, stage: 'childhood' });
    context.drawImage(sprite.canvas, Math.floor(canvas.width / 2) + sprite.ox, canvas.height - 4 + sprite.oy);
  }

  function show(nextStep: Step): void {
    step = nextStep;
    heading.textContent = STEP_HEADINGS[step];
    dialog.dataset.step = step;
    content.replaceChildren();
    let focusTarget: HTMLElement = heading;
    if (step === 'name') {
      const label = document.createElement('label');
      label.className = 'character-create__name';
      label.textContent = '名前（' + PLAYER_NAME_MAX_LENGTH + '文字まで）';
      const input = document.createElement('input');
      input.type = 'text';
      input.id = 'character-name';
      input.maxLength = PLAYER_NAME_MAX_LENGTH * 2;
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.value = name;
      const note = document.createElement('p');
      note.className = 'character-create__note';
      note.setAttribute('aria-live', 'polite');
      const update = () => {
        name = sanitizePlayerName(input.value);
        note.textContent = name ? `お母さんやメールから「${name}」と呼ばれます。` : `空欄のときは「${PLAYER_NAME_FALLBACK}」と呼ばれます。記号の一部は使えません。`;
      };
      input.addEventListener('input', update);
      input.addEventListener('change', () => { update(); input.value = name; });
      input.addEventListener('keydown', event => {
        if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); update(); show('gender'); }
      });
      update();
      label.append(input);
      content.append(label, note);
      focusTarget = input;
    } else if (step === 'confirm') {
      const choice = document.createElement('p');
      choice.className = 'character-create__summary';
      choice.textContent = `${name || PLAYER_NAME_FALLBACK} ・ ${GENDERS[gender].label} ・ ${describePersonality(personality).label}`;
      content.append(choice, abilityTable(personality));
    } else {
      const choices = document.createElement('fieldset');
      choices.className = 'character-create__options';
      choices.setAttribute('aria-label', step === 'gender' ? '性別' : '性格');
      content.append(choices);
      if (step === 'gender') {
        for (const id of ['male', 'female'] as const) {
          choices.append(radio('character-gender', id, GENDERS[id].label, gender, selected => {
            gender = selected;
            drawPreview();
          }));
        }
      } else {
        const effects = document.createElement('div');
        effects.setAttribute('aria-live', 'polite');
        const explanation = document.createElement('p');
        explanation.className = 'character-create__note';
        explanation.textContent = '括弧はバランス型との初期値の差。成長率は関連する行動に適用されます。';
        for (const id of PERSONALITY_IDS) {
          choices.append(radio('character-personality', id, describePersonality(id).label, personality, selected => {
            personality = selected;
            effects.replaceChildren(abilityTable(personality));
          }));
        }
        effects.append(abilityTable(personality));
        content.append(effects, explanation);
      }
    }
    footer.replaceChildren(title, ...(step === 'name' ? [] : [previous]), step === 'confirm' ? start : next);
    drawPreview();
    body.scrollTop = 0;
    if (dialog.open) focusTarget.focus();
  }

  function goBack(): void {
    if (step === 'name') dialog.close();
    else show(STEPS[STEPS.indexOf(step) - 1]);
  }

  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    goBack();
  });

  return {
    open() {
      if (dialog.open) return;
      name = '';
      gender = 'male';
      personality = DEFAULT_LIFE_PROFILE.personality;
      show('name');
      // The opening's global shortcut handler leaves controls outside its stage alone.
      dialog.showModal();
      dialog.querySelector<HTMLInputElement>('#character-name')?.focus();
    },
  };
}
