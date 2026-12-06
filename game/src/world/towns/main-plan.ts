import type { ObjectDef } from '../../core/types';

export interface ResidentialPlot {
  readonly id: string;
  readonly kind: 'house' | 'apartment';
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly style: string;
  readonly streetY: number;
  readonly yard: 'flowers' | 'tree' | 'drive' | 'court' | 'bikes';
}

/** Each address has its own building, setback and front garden; no repeated block generator. */
export const MAIN_RESIDENTIAL_PLOTS: readonly ResidentialPlot[] = [
  { id: 'town-north-veranda', kind: 'house', x: 2, y: 1, w: 7, h: 5, style: 'house-garden-veranda', streetY: 8, yard: 'flowers' },
  { id: 'town-north-walkup', kind: 'apartment', x: 13, y: 1, w: 10, h: 6, style: 'apartment-walkup', streetY: 8, yard: 'bikes' },
  { id: 'town-timber-cottage', kind: 'house', x: 32, y: 1, w: 8, h: 6, style: 'house-timber-cottage', streetY: 8, yard: 'tree' },
  { id: 'town-north-balconies', kind: 'apartment', x: 48, y: 1, w: 10, h: 6, style: 'apartment-balcony', streetY: 8, yard: 'court' },
  { id: 'town-cream-attic', kind: 'house', x: 66, y: 1, w: 10, h: 6, style: 'house-cream-dormer', streetY: 8, yard: 'flowers' },
  { id: 'town-blue-bay', kind: 'house', x: 2, y: 12, w: 7, h: 6, style: 'house-blue-bay', streetY: 22, yard: 'tree' },
  { id: 'town-modern-shed', kind: 'house', x: 14, y: 13, w: 8, h: 6, style: 'house-modern-shed', streetY: 22, yard: 'drive' },
  { id: 'town-white-cube', kind: 'house', x: 31, y: 13, w: 9, h: 7, style: 'house-white-cube', streetY: 22, yard: 'drive' },
  { id: 'town-courtyard-flats', kind: 'apartment', x: 48, y: 12, w: 9, h: 7, style: 'apartment-courtyard', streetY: 22, yard: 'court' },
  { id: 'town-red-brick', kind: 'house', x: 66, y: 12, w: 9, h: 6, style: 'house-red-brick', streetY: 22, yard: 'flowers' },
  { id: 'town-split-level', kind: 'house', x: 2, y: 26, w: 8, h: 6, style: 'house-split-level', streetY: 37, yard: 'drive' },
  { id: 'town-brick-lofts', kind: 'apartment', x: 14, y: 27, w: 10, h: 7, style: 'apartment-brick-lofts', streetY: 37, yard: 'bikes' },
  { id: 'town-courtyard-house', kind: 'house', x: 48, y: 27, w: 10, h: 7, style: 'house-courtyard', streetY: 37, yard: 'court' },
  { id: 'town-stone-gable', kind: 'house', x: 66, y: 27, w: 10, h: 6, style: 'house-stone-gable', streetY: 37, yard: 'tree' },
  { id: 'town-school-student-flats', kind: 'apartment', x: 91, y: 1, w: 9, h: 6, style: 'apartment-student', streetY: 8, yard: 'bikes' },
  { id: 'town-school-terrace', kind: 'house', x: 103, y: 1, w: 8, h: 6, style: 'house-terrace', streetY: 8, yard: 'flowers' },
  { id: 'town-school-roofdeck', kind: 'house', x: 114, y: 1, w: 8, h: 6, style: 'house-roofdeck', streetY: 8, yard: 'court' },
  { id: 'town-market-townhouse', kind: 'house', x: 2, y: 43, w: 5, h: 7, style: 'house-narrow-townhouse', streetY: 54, yard: 'flowers' },
  { id: 'town-market-corner', kind: 'apartment', x: 18, y: 43, w: 6, h: 8, style: 'apartment-corner', streetY: 54, yard: 'court' },
  { id: 'town-station-garden-flats', kind: 'apartment', x: 2, y: 65, w: 9, h: 8, style: 'apartment-garden', streetY: 75, yard: 'tree' },
  { id: 'town-station-terrace-flats', kind: 'apartment', x: 30, y: 65, w: 9, h: 7, style: 'apartment-roof-terrace', streetY: 75, yard: 'bikes' },
  { id: 'town-south-cedar', kind: 'house', x: 2, y: 81, w: 8, h: 7, style: 'house-cedar-wing', streetY: 89, yard: 'tree' },
  { id: 'town-south-sunroom', kind: 'house', x: 14, y: 81, w: 9, h: 7, style: 'house-sunroom', streetY: 89, yard: 'flowers' },
  { id: 'town-south-ceramic', kind: 'house', x: 31, y: 81, w: 9, h: 7, style: 'house-ceramic-hip', streetY: 89, yard: 'drive' },
  { id: 'town-south-ochre', kind: 'house', x: 44, y: 81, w: 9, h: 7, style: 'house-ochre-porch', streetY: 89, yard: 'flowers' },
  { id: 'town-shop-60-59', kind: 'apartment', x: 60, y: 82, w: 8, h: 8, style: 'apartment-ochre-gallery', streetY: 94, yard: 'bikes' },
  { id: 'town-house-70-59', kind: 'house', x: 70, y: 82, w: 7, h: 7, style: 'house-slate-attic', streetY: 94, yard: 'drive' },
  { id: 'town-river-olive', kind: 'house', x: 86, y: 81, w: 10, h: 8, style: 'house-olive-deck', streetY: 91, yard: 'court' },
  { id: 'town-apartment-70-66', kind: 'apartment', x: 98, y: 81, w: 8, h: 6, style: 'apartment-slate-stairs', streetY: 91, yard: 'bikes' },
  { id: 'town-river-brick-bay', kind: 'house', x: 108, y: 81, w: 6, h: 7, style: 'house-brick-bay', streetY: 91, yard: 'flowers' },
];

export const MAIN_SHOP_PLOTS = [
  { style: 'greengrocer', id: 'town-shop-30-47', x: 8, y: 44, w: 8, h: 6, streetY: 54 },
  { style: 'bookstore', id: 'town-shop-37-47', x: 30, y: 43, w: 8, h: 8, streetY: 54 },
  { style: 'candy', id: 'town-shop-44-47', x: 44, y: 47, w: 6, h: 6, streetY: 54 },
  { style: 'bakery', id: 'town-shop-58-47', x: 61, y: 44, w: 7, h: 7, streetY: 54 },
  { style: 'cafe', id: 'town-shop-65-47', x: 14, y: 67, w: 9, h: 7, streetY: 75 },
  { style: 'pharmacy', id: 'town-shop-72-47', x: 70, y: 44, w: 7, h: 8, streetY: 54 },
  { style: 'konbini', id: 'town-shop-51-47', x: 42, y: 67, w: 9, h: 6, streetY: 75 },
] as const;

export function mainShopDoor(style: typeof MAIN_SHOP_PLOTS[number]['style']): { x: number; y: number } {
  const plot = MAIN_SHOP_PLOTS.find(p => p.style === style)!;
  return { x: plot.x + Math.floor(plot.w / 2), y: plot.y + plot.h - 1 };
}

export const mainShopBuildings = (): ObjectDef[] => MAIN_SHOP_PLOTS.map(({ streetY: _streetY, ...plot }) => ({
  ...plot, kind: 'shop', solid: true, layer: 'sorted', facilityId: `shop-${plot.style}`,
}));
