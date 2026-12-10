import type { ObjectDef } from '../../core/types';

export type RoofForm = 'hip' | 'gable' | 'cross-gable' | 'shed' | 'flat' | 'stepped';
export type WallMaterial = 'plaster' | 'brick' | 'timber' | 'tile' | 'stone';
export type WindowForm = 'pair' | 'ribbon' | 'bay' | 'shutters' | 'tall';
export type BalconyForm = 'none' | 'left' | 'right' | 'full' | 'recessed';
export type HouseDetail = 'chimney' | 'solar' | 'planters' | 'pergola' | 'attic' | 'sunroom';

export interface ResidentialDesign {
  readonly id: string;
  readonly name: string;
  readonly kind: 'house' | 'apartment';
  readonly roof: RoofForm;
  readonly roofColor: string;
  readonly wall: string;
  readonly trim: string;
  readonly material: WallMaterial;
  readonly floors: 1 | 2 | 3;
  readonly windows: WindowForm;
  readonly balcony: BalconyForm;
  readonly porch: 'gable' | 'timber' | 'flat';
  readonly wing: 'none' | 'left' | 'right';
  readonly stairs: 'none' | 'left' | 'right';
  readonly detail: HouseDetail;
}

export interface LandmarkDesign {
  readonly id: string;
  readonly name: string;
  readonly kind: 'shop' | 'school' | 'university' | 'office' | 'station' | 'gym';
  readonly roofColor: string;
}
export type BuildingDesign = ResidentialDesign | LandmarkDesign;

function home(id: string, name: string, roof: RoofForm, roofColor: string, wall: string, trim: string,
  material: WallMaterial, floors: 1 | 2, windows: WindowForm, balcony: BalconyForm,
  porch: ResidentialDesign['porch'], wing: ResidentialDesign['wing'], detail: HouseDetail): ResidentialDesign {
  return { id, name, kind: 'house', roof, roofColor, wall, trim, material, floors, windows, balcony, porch, wing, stairs: 'none', detail };
}
function apartment(id: string, name: string, roof: RoofForm, roofColor: string, wall: string, trim: string,
  material: WallMaterial, floors: 2 | 3, windows: WindowForm, balcony: BalconyForm,
  stairs: ResidentialDesign['stairs'], wing: ResidentialDesign['wing'], detail: HouseDetail): ResidentialDesign {
  return { id, name, kind: 'apartment', roof, roofColor, wall, trim, material, floors, windows, balcony,
    porch: 'flat', wing, stairs, detail };
}

/** Each plot chooses an authored elevation; position never randomizes the architecture. */
export const RESIDENTIAL_DESIGNS: readonly ResidentialDesign[] = [
  home('house-garden-veranda', '庭と縁側の家', 'hip', '#62797a', '#e7ddbf', '#846a4c', 'plaster', 2, 'shutters', 'left', 'timber', 'right', 'planters'),
  home('house-timber-cottage', '木張りの平屋', 'gable', '#755b4e', '#b38a62', '#684d3c', 'timber', 1, 'pair', 'none', 'timber', 'none', 'chimney'),
  home('house-cream-dormer', '屋根窓の家', 'cross-gable', '#6d8497', '#eee0bf', '#9b6f52', 'plaster', 2, 'pair', 'none', 'gable', 'left', 'attic'),
  home('house-blue-bay', '出窓の青い家', 'gable', '#53677d', '#d6e2e2', '#6a858b', 'tile', 2, 'bay', 'right', 'gable', 'none', 'planters'),
  home('house-modern-shed', '片流れ屋根の家', 'shed', '#566269', '#dedad0', '#78837c', 'plaster', 2, 'ribbon', 'recessed', 'flat', 'left', 'solar'),
  home('house-white-cube', '白い箱形の家', 'flat', '#a8b7b7', '#f0eee1', '#777e76', 'plaster', 2, 'tall', 'left', 'flat', 'right', 'pergola'),
  home('house-red-brick', '赤れんがの家', 'hip', '#775653', '#b67961', '#e5d4ba', 'brick', 2, 'tall', 'none', 'gable', 'left', 'chimney'),
  home('house-split-level', '段屋根の家', 'stepped', '#648477', '#e6d2b2', '#77725b', 'plaster', 2, 'ribbon', 'right', 'flat', 'right', 'solar'),
  home('house-courtyard', '中庭に面した家', 'hip', '#7c826a', '#e5deca', '#8d795c', 'timber', 1, 'shutters', 'none', 'timber', 'left', 'pergola'),
  home('house-stone-gable', '石積みの切妻屋根', 'gable', '#617382', '#c1baaa', '#8a7661', 'stone', 2, 'pair', 'none', 'gable', 'right', 'chimney'),
  home('house-terrace', 'テラスのある家', 'shed', '#7b7166', '#e0c1a1', '#775b47', 'timber', 2, 'bay', 'full', 'timber', 'none', 'planters'),
  home('house-roofdeck', '屋上庭園の家', 'flat', '#929f99', '#e4ddd0', '#778686', 'tile', 2, 'ribbon', 'right', 'flat', 'left', 'pergola'),
  home('house-narrow-townhouse', '細長い町家', 'gable', '#656c73', '#d0b68f', '#675541', 'timber', 2, 'shutters', 'none', 'timber', 'none', 'attic'),
  home('house-cedar-wing', '杉板と離れの家', 'cross-gable', '#726c59', '#b99870', '#6c543e', 'timber', 2, 'ribbon', 'left', 'timber', 'right', 'solar'),
  home('house-sunroom', 'サンルームの家', 'hip', '#9a6e62', '#e4dcca', '#837b67', 'plaster', 1, 'bay', 'none', 'flat', 'right', 'sunroom'),
  home('house-ceramic-hip', '瓦屋根の和風住宅', 'hip', '#5b666b', '#e4d1ab', '#826345', 'plaster', 2, 'shutters', 'full', 'timber', 'left', 'planters'),
  home('house-ochre-porch', '黄土色のポーチの家', 'cross-gable', '#8d6d4c', '#ebd2a3', '#936b47', 'plaster', 2, 'tall', 'right', 'gable', 'none', 'chimney'),
  home('house-slate-attic', 'スレート屋根と屋根裏', 'gable', '#627386', '#d0d6d3', '#736c66', 'tile', 2, 'pair', 'left', 'flat', 'left', 'attic'),
  home('house-olive-deck', 'オリーブ色のデッキの家', 'shed', '#6e7c5e', '#dce0cb', '#7c714f', 'timber', 1, 'ribbon', 'none', 'timber', 'right', 'pergola'),
  home('house-brick-bay', 'れんがの出窓の家', 'cross-gable', '#6c6269', '#bc8d73', '#e1c8a7', 'brick', 2, 'bay', 'none', 'flat', 'left', 'planters'),
  home('house-white-veranda', '白壁と長い縁側', 'hip', '#6f7d87', '#f1ead7', '#8a6f50', 'plaster', 1, 'shutters', 'none', 'timber', 'left', 'solar'),
  home('house-terracotta-wing', '赤瓦と張り出しの家', 'cross-gable', '#a56e51', '#ead5b8', '#8f7259', 'plaster', 2, 'pair', 'full', 'gable', 'right', 'attic'),
  home('house-blue-courtyard', '青い屋根の中庭住宅', 'stepped', '#57788c', '#d8e1d5', '#789081', 'tile', 2, 'tall', 'recessed', 'flat', 'left', 'sunroom'),
  home('house-plaster-loft', '塗壁のロフト住宅', 'shed', '#806a60', '#e6ccba', '#79624f', 'plaster', 2, 'bay', 'left', 'gable', 'right', 'chimney'),
  apartment('apartment-walkup', '外階段のアパート', 'shed', '#728f88', '#e9ddc5', '#617a78', 'plaster', 2, 'pair', 'full', 'left', 'none', 'planters'),
  apartment('apartment-balcony', '連続バルコニーの集合住宅', 'flat', '#a5ada7', '#d1c3ad', '#748a87', 'tile', 3, 'ribbon', 'full', 'none', 'right', 'solar'),
  apartment('apartment-courtyard', '中庭型集合住宅', 'stepped', '#7c8985', '#e4d8bf', '#9b7c59', 'plaster', 2, 'shutters', 'recessed', 'right', 'left', 'pergola'),
  apartment('apartment-brick-lofts', 'れんがのロフト棟', 'gable', '#796a62', '#b78269', '#dfcfb4', 'brick', 3, 'tall', 'left', 'none', 'none', 'chimney'),
  apartment('apartment-student', '学生向けアパート', 'hip', '#5e7d8d', '#e2e2d3', '#69818a', 'plaster', 2, 'pair', 'right', 'right', 'none', 'solar'),
  apartment('apartment-corner', '角地の集合住宅', 'flat', '#8b9e9e', '#ddd5c2', '#657c7f', 'tile', 3, 'bay', 'left', 'none', 'right', 'planters'),
  apartment('apartment-garden', '緑の共用庭の集合住宅', 'hip', '#6e826a', '#e3dac0', '#83765c', 'plaster', 2, 'shutters', 'full', 'left', 'left', 'pergola'),
  apartment('apartment-roof-terrace', '屋上テラスのマンション', 'flat', '#989d94', '#d6cabc', '#7e8581', 'stone', 3, 'ribbon', 'recessed', 'none', 'left', 'planters'),
  apartment('apartment-ochre-gallery', '黄土色の外廊下棟', 'shed', '#86735b', '#dbc29b', '#73654f', 'plaster', 3, 'pair', 'full', 'right', 'none', 'solar'),
  apartment('apartment-slate-stairs', '灰屋根の階段棟', 'stepped', '#667281', '#e2dacc', '#677a86', 'tile', 2, 'tall', 'left', 'left', 'right', 'planters'),
  apartment('apartment-white-balcony', '白いバルコニー棟', 'flat', '#a3b1b5', '#eeeae0', '#869b9c', 'plaster', 3, 'pair', 'right', 'none', 'none', 'solar'),
  apartment('apartment-timber-court', '木張りのコートハウス', 'gable', '#766957', '#bd9b75', '#6e5b49', 'timber', 2, 'ribbon', 'recessed', 'right', 'left', 'pergola'),
  apartment('apartment-brick-corner', 'れんがの角棟', 'stepped', '#746d70', '#bf8c79', '#e6d8c0', 'brick', 3, 'bay', 'full', 'none', 'right', 'chimney'),
  apartment('apartment-cream-walkup', 'クリーム色の階段住宅', 'hip', '#83846d', '#eee0c0', '#998367', 'plaster', 2, 'shutters', 'left', 'right', 'none', 'planters'),
  apartment('apartment-garden-loggia', '庭に面したロッジア棟', 'flat', '#8e9c86', '#d8d4bf', '#79806b', 'stone', 3, 'tall', 'recessed', 'left', 'left', 'pergola'),
  apartment('apartment-copper-penthouse', '銅色の最上階のある棟', 'stepped', '#977568', '#ddd0bc', '#7e6a5b', 'tile', 3, 'ribbon', 'right', 'none', 'right', 'solar'),
  home('house-river-patio', '川辺のパティオ住宅', 'hip', '#738f83', '#e4dec9', '#8e7f5d', 'plaster', 1, 'bay', 'none', 'timber', 'right', 'pergola'),
  home('house-corner-gable', '隣町の角屋根住宅', 'cross-gable', '#89645d', '#ead5c4', '#886b57', 'brick', 2, 'tall', 'left', 'gable', 'left', 'chimney'),
  home('house-laneway-studio', '路地のアトリエ住宅', 'shed', '#637e89', '#cebda7', '#607579', 'timber', 2, 'ribbon', 'none', 'flat', 'right', 'attic'),
  home('house-pale-tile', '明るいタイル張り住宅', 'flat', '#a3b2b5', '#ece8d9', '#8e9f9b', 'tile', 2, 'bay', 'right', 'flat', 'none', 'solar'),
  home('house-canal-veranda', '水路沿いの縁側住宅', 'gable', '#6d7765', '#d6c29a', '#776148', 'timber', 1, 'shutters', 'none', 'timber', 'left', 'planters'),
  home('house-urban-cube', '市街地の三段屋根住宅', 'stepped', '#7f9496', '#dedbd0', '#657b7f', 'plaster', 2, 'tall', 'recessed', 'flat', 'right', 'sunroom'),
  apartment('apartment-campus-court', '大学前の中庭棟', 'hip', '#7a8e86', '#e5d8bf', '#9a8160', 'plaster', 3, 'pair', 'recessed', 'left', 'right', 'pergola'),
  apartment('apartment-river-balcony', '川に面したバルコニー棟', 'flat', '#94afb1', '#e3e3d7', '#709798', 'tile', 3, 'ribbon', 'full', 'none', 'left', 'planters'),
  apartment('apartment-urban-stairs', '市街地の外階段棟', 'shed', '#777e87', '#d9d0c1', '#66747c', 'plaster', 3, 'tall', 'right', 'right', 'none', 'solar'),
  apartment('apartment-station-brick', '駅前のれんが棟', 'flat', '#8f7a71', '#b67a65', '#e8d6bd', 'brick', 3, 'bay', 'left', 'none', 'right', 'chimney'),
  apartment('apartment-glass-corner', '大窓の角地マンション', 'stepped', '#73959c', '#d8e1df', '#587d89', 'tile', 3, 'tall', 'recessed', 'none', 'left', 'solar'),
  apartment('apartment-white-terrace', '白い段状テラス棟', 'stepped', '#a6b4ac', '#efeddf', '#8a9c8f', 'plaster', 3, 'ribbon', 'right', 'left', 'right', 'pergola'),
  apartment('apartment-campus-lofts', '大学通りのロフト棟', 'gable', '#697e86', '#d5b995', '#786650', 'timber', 3, 'tall', 'none', 'right', 'left', 'attic'),
  apartment('apartment-canal-gallery', '水路沿いの外廊下棟', 'hip', '#708b7c', '#d5d8c1', '#74866b', 'plaster', 2, 'shutters', 'full', 'left', 'none', 'planters'),
  apartment('apartment-south-court', '南側のコートハウス', 'flat', '#9c9483', '#dfc9ad', '#9a7c5e', 'stone', 2, 'bay', 'recessed', 'right', 'right', 'sunroom'),
  apartment('apartment-maple-walkup', '並木道の階段住宅', 'cross-gable', '#946c54', '#e2caa8', '#8d765b', 'brick', 2, 'pair', 'left', 'left', 'none', 'planters'),
];

const family = home('family-house', '主人公の実家', 'cross-gable', '#836b62', '#eee0c2', '#8b684c', 'plaster', 2, 'shutters', 'right', 'gable', 'left', 'planters');
const neighborHome = apartment('neighbor-home', '主人公のアパート', 'shed', '#708890', '#c29478', '#e3d2b7', 'brick', 2, 'tall', 'full', 'left', 'right', 'planters');

const facilityDesigns: Readonly<Record<string, BuildingDesign>> = {
  'home-family': family,
  'neighbor-home': neighborHome,
  'shop-greengrocer': { id: 'main-greengrocer', name: '八百屋', kind: 'shop', roofColor: '#6e8055' },
  'shop-bookstore': { id: 'main-bookstore', name: '本町の本屋', kind: 'shop', roofColor: '#697a88' },
  'shop-candy': { id: 'main-candy', name: '駄菓子屋', kind: 'shop', roofColor: '#886c57' },
  'shop-konbini': { id: 'main-konbini', name: '本町のコンビニ', kind: 'shop', roofColor: '#acb8b3' },
  'shop-bakery': { id: 'main-bakery', name: 'パン屋', kind: 'shop', roofColor: '#a5754e' },
  'shop-cafe': { id: 'main-cafe', name: '本町のカフェ', kind: 'shop', roofColor: '#658276' },
  'shop-pharmacy': { id: 'main-pharmacy', name: '薬局', kind: 'shop', roofColor: '#91a6a0' },
  'neighbor-shop-cafe': { id: 'neighbor-cafe', name: '大学通りのカフェ', kind: 'shop', roofColor: '#7c6d58' },
  'neighbor-shop-bookstore': { id: 'neighbor-bookstore', name: '大学通りの本屋', kind: 'shop', roofColor: '#796862' },
  'neighbor-shop-konbini': { id: 'neighbor-konbini', name: '駅前のコンビニ', kind: 'shop', roofColor: '#a1b3b8' },
  'neighbor-izakaya': { id: 'neighbor-izakaya', name: '駅南の居酒屋', kind: 'shop', roofColor: '#596468' },
  school: { id: 'main-school', name: '中学校', kind: 'school', roofColor: '#9baead' },
  'high-school': { id: 'neighbor-school', name: 'みなと高校', kind: 'school', roofColor: '#819aa6' },
  university: { id: 'neighbor-university', name: '隣町大学', kind: 'university', roofColor: '#976b59' },
  'vocational-school': { id: 'neighbor-vocational-school', name: '隣町専門学校', kind: 'school', roofColor: '#4e7776' },
  office: { id: 'neighbor-office', name: '会社', kind: 'office', roofColor: '#557e91' },
  station: { id: 'main-station', name: '町の駅', kind: 'station', roofColor: '#647c7b' },
  'station-neighbor': { id: 'neighbor-station', name: '隣町の駅', kind: 'station', roofColor: '#8cabb3' },
  'school-gym': { id: 'main-gym', name: '中学校の体育館', kind: 'gym', roofColor: '#778c78' },
  'high-school-gym': { id: 'neighbor-gym', name: '高校の体育館', kind: 'gym', roofColor: '#7c93aa' },
};
const residentialById = new Map(RESIDENTIAL_DESIGNS.map(design => [design.id, design]));

export function buildingDesign(object: Pick<ObjectDef, 'kind' | 'style' | 'facilityId'>): BuildingDesign | undefined {
  const design = residentialById.get(object.style ?? '') ?? facilityDesigns[object.facilityId ?? ''];
  return design?.kind === object.kind ? design : undefined;
}

export function isResidentialDesign(design: BuildingDesign): design is ResidentialDesign {
  return design.kind === 'house' || design.kind === 'apartment';
}
