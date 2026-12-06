/** Small original pixel icons, drawn from rectangles so no external assets are required. */
type PixelRect = readonly [number, number, number, number, string];
const SHAPES: Record<string, readonly PixelRect[]> = {
  notebook: [[3, 2, 10, 12, '#7b4e37'], [4, 2, 9, 11, '#e5b66e'], [5, 3, 1, 9, '#fff0c0'], [7, 5, 5, 1, '#986d47'], [7, 8, 5, 1, '#986d47']],
  pencil: [[4, 2, 3, 2, '#ca7659'], [4, 4, 3, 8, '#e2b352'], [4, 11, 3, 2, '#f7dfae'], [5, 13, 1, 2, '#544c47'], [7, 5, 1, 6, '#9e763d']],
  water: [[6, 1, 4, 2, '#5f8490'], [5, 3, 6, 2, '#bfe9e5'], [4, 5, 8, 9, '#71b6c3'], [5, 6, 6, 7, '#bfe9e5'], [5, 9, 6, 2, '#ecf5da']],
  snack: [[4, 2, 8, 1, '#b95f4b'], [3, 3, 10, 10, '#d88251'], [4, 5, 8, 6, '#efcf82'], [6, 6, 4, 3, '#a76542'], [4, 13, 8, 1, '#b95f4b']],
  towel: [[3, 3, 10, 10, '#d9b9a4'], [4, 4, 8, 8, '#f4e6d3'], [4, 9, 8, 2, '#90b5a0'], [5, 5, 6, 1, '#fff9e8']],
  bread: [[4, 4, 8, 1, '#a9683f'], [3, 5, 10, 1, '#bc7946'], [2, 6, 12, 6, '#d99b55'], [3, 12, 10, 2, '#b77843'], [4, 7, 3, 1, '#f4d395'], [8, 6, 3, 1, '#f4d395']],
  clothing: [[5, 2, 6, 2, '#df8f81'], [3, 4, 10, 3, '#e8b1a0'], [2, 5, 3, 3, '#e8b1a0'], [11, 5, 3, 3, '#e8b1a0'], [4, 7, 8, 7, '#d88173'], [7, 3, 2, 2, '#f5dfc2']],
  umbrella: [[7, 2, 2, 2, '#59636b'], [4, 4, 8, 1, '#718da0'], [2, 5, 12, 3, '#8eb5c0'], [1, 8, 14, 1, '#4f7788'], [7, 9, 2, 4, '#59636b'], [8, 13, 3, 1, '#59636b']],
  key: [[3, 3, 6, 6, '#e3b95d'], [5, 5, 2, 2, '#6b513b'], [8, 7, 5, 2, '#e3b95d'], [11, 8, 2, 4, '#e3b95d'], [9, 8, 2, 3, '#e3b95d']],
  'guide-phone': [[4,1,8,14,'#2d3039'],[5,2,6,11,'#91c5d8'],[6,3,2,2,'#f3e8c5'],[9,3,1,2,'#6fa87d'],[6,6,2,2,'#8baddd'],[9,6,1,2,'#e6ae7c'],[7,14,2,1,'#b3b5bc']],
  'guide-bike': [[1,8,5,1,'#29343c'],[1,12,5,1,'#29343c'],[0,9,1,3,'#29343c'],[6,9,1,3,'#29343c'],[10,8,5,1,'#29343c'],[10,12,5,1,'#29343c'],[9,9,1,3,'#29343c'],[15,9,1,3,'#29343c'],[3,9,9,1,'#9ed2e2'],[4,6,1,4,'#9ed2e2'],[5,6,7,1,'#9ed2e2'],[10,4,1,6,'#9ed2e2'],[11,3,3,1,'#e9e2cf'],[3,5,3,1,'#e9e2cf'],[7,10,2,1,'#e9e2cf']],
  card: [[2, 4, 12, 8, '#7ba9a1'], [3, 5, 10, 6, '#c9e1c8'], [3, 7, 10, 2, '#526f74'], [4, 10, 3, 1, '#f4eee0']],
  apple: [[7, 1, 2, 4, '#75513e'], [9, 2, 3, 2, '#76924f'], [3, 5, 10, 7, '#bf5348'], [4, 12, 8, 2, '#a73c39'], [4, 6, 2, 3, '#e98770']],
  carrot: [[8, 1, 2, 4, '#689147'], [10, 2, 2, 3, '#8aaa55'], [5, 5, 6, 3, '#e9913c'], [5, 8, 5, 2, '#da7d31'], [4, 10, 4, 2, '#da7d31'], [4, 12, 2, 2, '#c6682c']],
  bandage: [[2, 5, 12, 6, '#d4a97c'], [5, 5, 6, 6, '#efc59a'], [6, 6, 4, 4, '#f8e5c8'], [3, 7, 1, 1, '#a87a50'], [12, 8, 1, 1, '#a87a50']],
  mask: [[1, 6, 3, 5, '#90b4bd'], [12, 6, 3, 5, '#90b4bd'], [3, 4, 10, 9, '#d4e8e7'], [4, 7, 8, 1, '#a0c7ca'], [4, 10, 8, 1, '#a0c7ca']],
  'cafeteria-set-meal': [[1,3,14,11,'#987653'],[2,4,12,9,'#d3b38b'],[3,5,6,6,'#f5f2de'],[10,5,3,4,'#b27842'],[10,10,3,2,'#6b9864']],
  'cafeteria-curry': [[1,4,14,9,'#a0afa9'],[2,5,12,7,'#ede8d8'],[3,6,5,5,'#f7f4df'],[8,6,5,5,'#ae7840'],[9,7,2,2,'#e0b065']],
  'cafeteria-udon': [[2,4,12,9,'#7e99a2'],[3,5,10,6,'#b68a56'],[4,6,8,1,'#eadbb1'],[4,8,8,1,'#eadbb1'],[5,10,6,1,'#eadbb1'],[7,7,2,2,'#6c995e']],
  item: [[3, 4, 10, 9, '#9d7350'], [4, 5, 8, 7, '#e2bf88'], [7, 4, 2, 9, '#c58a5c'], [4, 7, 8, 2, '#c58a5c']],
};

export function itemIcon(id: string): SVGSVGElement {
  const key = id.startsWith('cafeteria-') && Object.hasOwn(SHAPES,id) ? id : id === 'guide-phone' || id === 'guide-bike' ? id : id === 'apple' || id === 'carrot' || id === 'bandage' || id === 'mask' ? id
    : /notebook|book/.test(id) ? 'notebook' : /pencil|pen/.test(id) ? 'pencil'
    : /water|drink/.test(id) ? 'water' : /snack|food/.test(id) ? 'snack'
      : /towel/.test(id) ? 'towel' : /bread/.test(id) ? 'bread'
        : /shirt|cloth|outfit/.test(id) ? 'clothing' : /umbrella/.test(id) ? 'umbrella'
          : /key/.test(id) ? 'key' : /card/.test(id) ? 'card' : 'item';
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(namespace, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('shape-rendering', 'crispEdges');
  for (const [x, y, width, height, fill] of SHAPES[key]) {
    const rect = document.createElementNS(namespace, 'rect');
    for (const [name, value] of Object.entries({ x, y, width, height, fill })) rect.setAttribute(name, String(value));
    svg.append(rect);
  }
  return svg;
}
