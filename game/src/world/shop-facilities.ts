import type { ShopFurnishing, ShopInteriorDefinition } from './shops/definitions';

const floor = (id: string, x: number, y: number, w: number, h: number, style = 'tile-mint'): ShopFurnishing =>
  ({ id, kind: 'shop-floor', x, y, w, h, style, solid: false, layer: 'decal' });
const wall = (id: string, x: number, y: number, w = 1, h = 1, style = 'plain'): ShopFurnishing =>
  ({ id, kind: 'facility-partition', x, y, w, h, style, ...(h > w ? { facing: 'right' as const } : {}) });
const door = (id: string, x: number, y: number, facing: 'down' | 'right' | 'left', style: string): ShopFurnishing =>
  ({ id, kind: 'facility-door', x, y, w: 1, h: 1, facing, style, solid: false, layer: 'decal' });

/** Toilet in the northwest corner shares the exterior north and west walls. */
function northWestToilet(): ShopFurnishing[] {
  return [floor('toilet-floor',1,1,3,3),
    wall('toilet-east',3,1,1,2),wall('toilet-front-left',1,3),wall('toilet-front-right',3,3),
    door('toilet-door',2,3,'down','toilet'),
    { id:'toilet',kind:'school-toilet',x:1,y:1,w:1,h:1 },
    { id:'toilet-basin',kind:'facility-washbasin',x:2,y:1,w:1,h:1 }];
}

export const MAIN_KONBINI_FURNISHINGS: readonly ShopFurnishing[] = [
  floor('floor',1,1,12,8,'tile'),
  { id:'entry-rug',kind:'shop-rug',style:'konbini',x:5,y:8,w:4,h:1,solid:false,layer:'decal' },
  ...northWestToilet(),
  { id:'drinks',kind:'konbini-cooler',style:'drinks',x:4,y:1,w:3,h:1 },
  { id:'chilled',kind:'konbini-cooler',style:'chilled-food',x:7,y:1,w:2,h:1 },
  floor('stockroom-floor',10,1,3,3),wall('stockroom-west',9,1,1,3,'staff'),
  wall('stockroom-front-left',10,3),wall('stockroom-front-right',12,3),door('stockroom-door',11,3,'down','staff'),
  { id:'stockroom-drinks',kind:'facility-stock-rack',x:10,y:1,w:1,h:1 },
  { id:'stockroom-boxes',kind:'facility-stock-rack',x:12,y:1,w:1,h:1 },
  { id:'snacks',kind:'konbini-gondola',style:'snacks',facing:'right',x:3,y:4,w:1,h:3 },
  { id:'daily',kind:'konbini-gondola',style:'daily',facing:'right',x:6,y:4,w:1,h:3 },
  { id:'counter',kind:'konbini-counter',x:9,y:5,w:3,h:1 },
  { id:'freezer',kind:'konbini-ice-freezer',x:11,y:7,w:2,h:1 },
  { id:'magazines',kind:'konbini-magazine',facing:'up',x:1,y:8,w:3,h:1 },
];

export function conveniencePlan(shop: ShopInteriorDefinition): ShopInteriorDefinition {
  return { ...shop, clerkEnclosure: false, clerk:{...shop.clerk,x:13,y:4}, furnishings:[
    floor('floor',1,1,15,10,'tile'),
    { id:'entry-rug',kind:'shop-rug',style:'konbini',x:7,y:10,w:4,h:1,solid:false,layer:'decal' },
    ...northWestToilet(),
    { id:'drinks',kind:'konbini-cooler',style:'drinks',x:4,y:1,w:4,h:1,name:'飲み物のケース',line:'通学や仕事の合間に持っていけるお茶とジュースが冷えている。' },
    { id:'chilled',kind:'konbini-cooler',style:'chilled-food',x:8,y:1,w:3,h:1 },
    floor('stockroom-floor',12,1,4,3),wall('stockroom-west',11,1,1,3),
    wall('stockroom-front-left',12,3,2,1,'staff'),wall('stockroom-front-right',15,3),door('stockroom-door',14,3,'down','staff'),
    { id:'stockroom-crates',kind:'facility-stock-rack',x:12,y:1,w:4,h:1 },
    { id:'lunch',kind:'konbini-gondola',style:'lunch',x:2,y:5,w:6,h:1,name:'お弁当の島',line:'両側からおにぎりやお弁当を選べる、低い陳列棚。' },
    { id:'snacks',kind:'konbini-gondola',style:'snacks',x:2,y:8,w:3,h:1,name:'お菓子の棚',line:'小分けのお菓子と、みんなで食べる袋のお菓子。' },
    { id:'daily',kind:'konbini-gondola',style:'daily',x:6,y:8,w:3,h:1,name:'日用品の棚',line:'ノートやペン、電池など、急に必要になったものが並ぶ。' },
    { id:'counter',kind:'konbini-counter',x:11,y:5,w:3,h:1 },
    { id:'counter-side',kind:'konbini-counter',style:'side',x:14,y:5,w:1,h:1 },
    { id:'freezer',kind:'konbini-ice-freezer',x:12,y:8,w:3,h:1 },
    { id:'magazines',kind:'konbini-magazine',facing:'up',x:1,y:10,w:4,h:1 },
    { id:'recycling',kind:'facility-service-bin',x:14,y:10,w:2,h:1 },
  ] };
}

/** Keep the named story seats; consolidate the work zone around a real staff aisle. */
export function cafePlan(shop: ShopInteriorDefinition, neighbor = false): ShopInteriorDefinition {
  const left=neighbor?9:8, right=shop.width-2, till=neighbor?16:14, front=neighbor?14:12;
  const toiletY=shop.height-4;
  return { ...shop, clerkEnclosure:false, clerk:{...shop.clerk,x:till,y:2}, furnishings:[
    ...shop.furnishings,
    floor('kitchen-floor',left,1,right-left+1,3,'tile-mint'),
    wall('staff-kitchen-side',left-1,1,1,2,'staff'),
    ...(!neighbor?[{id:'window-west',kind:'window',x:1,y:0,w:4,h:1,solid:false,layer:'decal' as const}]:[]),
    { id:'wash-line',kind:'service-prep',style:'sink',x:left,y:1,w:2,h:1 },
    { id:'brew-bar',kind:'cafe-brew-bar',x:left+2,y:1,w:right-left-3,h:1,name:'コーヒーカウンター',line:'奥の洗い場から豆を挽く場所、エスプレッソマシンへと、作業台がつながっている。' },
    { id:'cold-storage',kind:'fridge',x:right-1,y:1,w:2,h:1 },
    { id:'cake-case',kind:'cafe-cake-case',x:left,y:3,w:3,h:1,name:'今日のケーキ',line:'調理場側から補充できるケースに、ケーキとプリンが並んでいる。' },
    { id:'counter',kind:'cafe-counter',x:front,y:3,w:3,h:1 },
    { id:'counter-side',kind:'service-pass-counter',x:front+3,y:3,w:right-front-3,h:1 },
    // The neighbor cafe uses the former restroom corner for a book shelf.
    ...(neighbor ? [
      { id:'bookshelf-south-west',kind:'bookstore-tall-shelf',style:'a',x:1,y:toiletY,w:3,h:1,name:'本棚',line:'小説や雑誌が並ぶ本棚。' },
    ] : [
      floor('toilet-floor',1,toiletY,3,3),wall('toilet-back',1,toiletY-1,3),
      wall('toilet-east-back',3,toiletY),wall('toilet-east-front',3,toiletY+2),
      door('toilet-door',3,toiletY+1,'right','toilet'),
      { id:'toilet',kind:'school-toilet',x:1,y:toiletY,w:1,h:1 },
      { id:'toilet-basin',kind:'facility-washbasin',x:2,y:toiletY,w:1,h:1 },
    ]),
  ] };
}

export const IZAKAYA_FURNISHINGS: readonly ShopFurnishing[] = [
  floor('kitchen-floor',1,1,14,3,'tile-mint'),
  { id:'kitchen-prep',kind:'service-prep',x:1,y:1,w:3,h:1 },
  { id:'kitchen-hob',kind:'service-prep',style:'hob',x:4,y:1,w:3,h:1 },
  { id:'kitchen-sink',kind:'service-prep',style:'sink',x:9,y:1,w:3,h:1 },
  { id:'kitchen-fridge',kind:'fridge',x:13,y:1,w:2,h:1 },
  { id:'service-west',kind:'service-pass-counter',x:1,y:3,w:5,h:1 },
  { id:'service-east',kind:'service-pass-counter',x:10,y:3,w:5,h:1 },
  { id:'tatami-west',kind:'izakaya-tatami',x:2,y:4,w:5,h:3,solid:false,layer:'decal' },
  { id:'tatami-east',kind:'izakaya-tatami',x:9,y:4,w:5,h:3,solid:false,layer:'decal' },
  { id:'table-west',kind:'izakaya-table',x:3,y:5,w:4,h:1 },
  { id:'table-east',kind:'izakaya-table',x:9,y:5,w:4,h:1 },
  ...[{x:4,y:4},{x:6,y:4},{x:4,y:6},{x:6,y:6},{x:10,y:4},{x:12,y:4},{x:10,y:6},{x:12,y:6}].map((p,n):ShopFurnishing=>
    ({ id:`zabuton-${n}`,kind:'izakaya-zabuton',...p,w:1,h:1,style:n>3?'indigo':'rust',facing:p.y===4?'down':'up',solid:false,layer:'decal' })),
  wall('seating-west-screen',1,4,1,3,'lattice'),
  { id:'shoe-rack',kind:'izakaya-shoe-rack',x:1,y:8,w:3,h:1 },
  { id:'entry-rug',kind:'shop-rug',style:'cafe',x:6,y:9,w:4,h:1,solid:false,layer:'decal' },
  floor('toilet-floor',12,8,3,2),wall('toilet-back',12,7,3),wall('toilet-west-front',12,9),
  door('toilet-door',12,8,'left','toilet'),
  { id:'toilet',kind:'school-toilet',x:14,y:8,w:1,h:1 },
  { id:'toilet-basin',kind:'facility-washbasin',x:14,y:9,w:1,h:1 },
];
