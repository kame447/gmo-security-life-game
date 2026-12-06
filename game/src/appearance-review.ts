/** 年代別の服装・家族の見た目を並べて確認するページ（試作）。ゲームと同じ描画関数をそのまま呼ぶ。 */
import { APPEARANCE_OPTIONS, DEFAULT_APPEARANCE, type PlayerAppearance } from './core/appearance';
import { characterSprite, playerSprite } from './render/sprites';
import { STORY_STAGES } from './story/config';

const SCALE = 6;
const params = new URLSearchParams(location.search);
const pick = <T extends string>(key: string, options: readonly { id: string }[], fallback: T): T =>
  (options.find(o => o.id === params.get(key))?.id ?? fallback) as T;
const mine: PlayerAppearance = {
  ...DEFAULT_APPEARANCE,
  silhouette: pick('silhouette', APPEARANCE_OPTIONS.silhouette, DEFAULT_APPEARANCE.silhouette),
  hairStyle: pick('hairStyle', APPEARANCE_OPTIONS.hairStyle, DEFAULT_APPEARANCE.hairStyle),
  hairColor: pick('hairColor', APPEARANCE_OPTIONS.hairColor, DEFAULT_APPEARANCE.hairColor),
  outfit: pick('outfit', APPEARANCE_OPTIONS.outfit, DEFAULT_APPEARANCE.outfit),
  outfitColor: pick('outfitColor', APPEARANCE_OPTIONS.outfitColor, DEFAULT_APPEARANCE.outfitColor),
};

function sprite(source: { canvas: HTMLCanvasElement }, label: string): HTMLElement {
  const figure = document.createElement('figure');
  const canvas = document.createElement('canvas');
  canvas.width = source.canvas.width * SCALE; canvas.height = source.canvas.height * SCALE;
  const c = canvas.getContext('2d')!;
  c.imageSmoothingEnabled = false;
  c.drawImage(source.canvas, 0, 0, canvas.width, canvas.height);
  const caption = document.createElement('figcaption');
  caption.textContent = label;
  figure.append(canvas, caption);
  return figure;
}

const host = document.querySelector('#stages')!;
for (const stage of STORY_STAGES) {
  const row = document.createElement('section');
  row.id = stage.id; row.className = 'stage';
  const title = document.createElement('h2'); title.textContent = stage.name;
  const sprites = document.createElement('div'); sprites.className = 'sprites';
  for (const [facing, label] of [['down', '正面'], ['up', '背面'], ['right', '横'] as const] as const) {
    sprites.append(sprite(playerSprite(mine, facing, 0, false, stage.id), `主人公・${label}`));
  }
  sprites.append(sprite(playerSprite(mine, 'right', 1, true, stage.id), '自転車'));
  sprites.append(sprite(characterSprite('mother', 'down', 0, stage.id), 'おかあさん'));
  const link = document.createElement('a');
  link.href = `/?skipOpening=1&localReview=age-${stage.id}`; link.textContent = 'ゲームの中で見る（自宅）';
  link.className = 'go'; link.target = 'gmo-local-review-game';
  row.append(title, sprites, link);
  host.append(row);
}
