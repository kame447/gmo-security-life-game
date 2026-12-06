// Original, compact illustrated card faces. Shape and colour both identify a pair.
const motifs = [
  ['ゴールドスター','#f3b33e','M16 2 20 11 30 12 23 19 25 29 16 24 7 29 9 19 2 12 12 11Z'],
  ['水晶','#47c7ea','M16 2 28 11 24 25 16 30 8 25 4 11Z'],
  ['山','#6ebc83','M2 27 13 5 19 16 24 10 31 27Z'],
  ['ハート','#ef759d','M16 29 4 17C-3 8 8 1 16 10 24 1 35 8 28 17Z'],
  ['太陽','#ee9256','M16 1 19 7 25 4 25 11 31 16 25 21 25 28 19 25 16 31 13 25 7 28 7 21 1 16 7 11 7 4 13 7Z'],
  ['月','#9789ec','M26 3C9-3 1 11 5 21S24 34 30 19C19 24 10 13 26 3Z'],
  ['花','#e18bc3','M16 9C8-5 0 10 10 14 0 16 5 29 14 23 15 36 29 28 23 20 36 16 25 4 20 11 18 2 14 3 16 9Z'],
  ['葉','#65c9a0','M4 28 10 20C-1 4 16 1 29 3 31 17 22 32 10 25Z'],
  ['雪の結晶','#7fb4f1','M14 2H18V12L25 5 28 8 21 15H31V19H21L28 26 25 29 18 22V31H14V22L7 29 4 26 11 19H1V15H11L4 8 7 5 14 12Z'],
  ['炎','#ee7655','M17 2C28 13 20 12 26 15 36 31 7 36 4 22 3 15 10 11 11 7 11 17 18 13 17 2Z'],
  ['雫','#5ba9ee','M16 2C11 12 4 17 4 22A12 12 0 0 0 28 22C28 17 21 12 16 2Z'],
  ['音符','#c57bed','M12 6 27 2V22C27 31 13 31 14 24 14 20 20 18 23 20V9L16 11V26C16 35 2 33 3 26 3 22 9 21 12 23Z'],
  ['鍵','#e9a952','M12 3A9 9 0 1 1 12 21L27 30 30 25 25 21 27 17 19 13A9 9 0 0 1 12 3ZM9 12A3 3 0 1 0 15 12 3 3 0 0 0 9 12Z'],
  ['王冠','#f0bf60','M2 8 10 15 16 4 22 15 30 8 26 28H6Z'],
  ['雲','#a7c8f3','M8 26C-2 26-1 13 8 13 6 2 22 1 24 12 35 11 35 26 25 26Z'],
  ['傘','#ea90ad','M2 15C3-1 29-1 30 15H18V25Q18 32 11 30Q6 29 7 24H11Q10 28 14 27V15Z'],
  ['ロケット','#7ac6dd','M17 2Q29 3 28 14L20 23 12 25 7 20 9 12Z M9 12 2 17 5 24 10 20Z M20 23 21 30 29 25 27 17Z'],
  ['錨','#7ea3dd','M13 7A4 4 0 1 1 19 7V12H25V16H18V25Q26 24 26 18L31 22Q27 31 16 31 5 31 1 22L6 18Q6 24 14 25V16H7V12H13Z'],
  ['きのこ','#e38367','M13 18H19L22 29H10Z M2 18C2 0 30 0 30 18Q16 23 2 18Z'],
  ['蝶','#b49ae9','M16 14C-2-7-5 19 10 20-3 32 16 37 16 22 17 37 35 32 22 20 37 19 34-7 16 14Z'],
  ['さかな','#64c7bd','M1 7 10 13C17 3 29 8 31 16 29 24 17 29 10 19L1 25Z'],
  ['本','#df9f73','M2 5Q10 2 16 8 23 2 30 5V27Q23 24 16 30 10 24 2 27Z'],
  ['ランプ','#f6cc73','M16 2 27 19H5Z M13 19H19V27H24V30H8V27H13Z'],
  ['稲妻','#b0dc65','M19 1 3 19H14L11 31 30 12H19Z'],
] as const;

export const memoCardName = (value:number):string => motifs[value]?.[0] ?? 'カード';

export function memoCardArt(value?:number): SVGSVGElement {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 32 32');
  svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
  if(value===undefined){
    svg.classList.add('memo-card-emblem');
    svg.innerHTML='<path d="M16 3 29 16 16 29 3 16Z" fill="none" stroke="#b9aaff" stroke-width="1.5"/><path d="M16 8 18 14 24 16 18 18 16 24 14 18 8 16 14 14Z" fill="#e6ddff"/><path d="M16 1V4M16 28V31M1 16H4M28 16H31" stroke="#e6ddff" stroke-width="1.3"/>';
  }else{
    const motif=motifs[value];
    if(!motif)return svg;
    svg.classList.add('memo-card-art');
    const [name,color,shape]=motif;
    svg.innerHTML='<path d="'+shape+'" fill="'+color+'" stroke="#25314a" stroke-width="1.15" stroke-linejoin="round" fill-rule="evenodd"/><path d="M7 6 9 4" stroke="#fff" stroke-opacity=".7" stroke-width="2" stroke-linecap="round"/>';
    // These details improve identification of similarly coloured silhouettes.
    if(name==='水晶')svg.innerHTML+='<path d="M16 2 12 14 16 30 20 14Z" fill="#fff" opacity=".43"/>';
    if(name==='太陽')svg.innerHTML+='<circle cx="16" cy="16" r="8" fill="#ffdd83"/>';
    if(name==='花')svg.innerHTML+='<circle cx="16" cy="16" r="4" fill="#ffdf81" stroke="#25314a" stroke-width="1"/>';
    if(name==='葉')svg.innerHTML+='<path d="M5 28 25 7M11 20 9 12M18 13 25 15" stroke="#e6ffcf" stroke-width="1.7" fill="none"/>';
    if(name==='炎')svg.innerHTML+='<path d="M16 16Q27 31 16 30 6 30 16 16Z" fill="#ffcf67"/>';
    if(name==='ロケット')svg.innerHTML+='<circle cx="20" cy="11" r="4" fill="#304c82" stroke="#fff" stroke-width="1.1"/>';
    if(name==='さかな')svg.innerHTML+='<circle cx="25" cy="15" r="1.7" fill="#25314a"/>';
    if(name==='きのこ')svg.innerHTML+='<path d="M9 10H12M20 8H23M16 15H19" stroke="#fff4e4" stroke-width="3" stroke-linecap="round"/>';
    if(name==='本')svg.innerHTML+='<path d="M16 8V29M5 10 12 12M20 12 27 10M5 16 12 18M20 18 27 16" fill="none" stroke="#fff3d4" stroke-width="1.8"/>';
  }
  return svg;
}
