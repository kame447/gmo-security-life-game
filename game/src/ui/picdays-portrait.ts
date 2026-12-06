import { identityHash } from '../phone/picdays-catalog';

export type HairStyle = 'short'|'swept'|'bob'|'long'|'tied';
export type Expression = 'smile'|'laugh'|'calm'|'singing';
export interface PersonDesign {
  key:string; skin:string; shade:string; hair:string; hairLight:string;
  eye:string; clothing:string; style:HairStyle; glasses:boolean;
}
const skinTones = [
  ['#f4ceb2','#dba086'],['#f1bc99','#cf886c'],['#dfb092','#be7e62'],['#edc9b8','#cf9688'],
] as const;
const hairTones = [
  ['#35343e','#6e6065'],['#513b37','#98715c'],['#393c4c','#727b92'],['#77513f','#bd9273'],['#473545','#896777'],
] as const;
const shirts=['#466e7d','#9c667b','#63856e','#ac7651','#637fa1','#7a658e'];
const styles:HairStyle[]=['short','swept','bob','long','tied'];

/** A person's identity determines facial features, independent of post or camera seed. */
export function personDesign(key:string):PersonDesign {
  const h=identityHash(key);
  const skin=skinTones[h%skinTones.length],hair=hairTones[(h>>>4)%hairTones.length];
  const base:PersonDesign={key,skin:skin[0],shade:skin[1],hair:hair[0],hairLight:hair[1],
    eye:['#543a35','#4d626b','#755040','#3c4d56'][(h>>>8)%4],
    clothing:shirts[(h>>>12)%shirts.length],style:styles[(h>>>17)%styles.length],glasses:(h>>>23)%7===0};
  const presets:Record<string,Partial<PersonDesign>>={
    haru:{skin:'#f1bc99',shade:'#cf886c',hair:'#493933',hairLight:'#8c6d58',eye:'#5a443b',clothing:'#3a7484',style:'short',glasses:false},
    aoi:{skin:'#f4ceb2',shade:'#dba086',hair:'#383744',hairLight:'#706779',eye:'#5a465c',clothing:'#9f6d8b',style:'bob',glasses:false},
    '水瀬ユイ':{skin:'#f3c9b0',shade:'#dba08a',hair:'#74503e',hairLight:'#c79a77',eye:'#5f4640',clothing:'#a581c1',style:'long',glasses:false},
    '瀬川レン':{skin:'#e6b190',shade:'#be805f',hair:'#343b43',hairLight:'#666f76',eye:'#3e4852',clothing:'#357e87',style:'swept',glasses:false},
    '星野ナナ':{skin:'#f2cbbb',shade:'#d29a8d',hair:'#4c3446',hairLight:'#947082',eye:'#644555',clothing:'#b46a82',style:'tied',glasses:false},
    'self':{skin:'#f0c4a5',shade:'#d59b7f',hair:'#4c3d38',hairLight:'#927462',eye:'#584a42',clothing:'#6486a4',style:'short',glasses:false},
  };
  return {...base,...presets[key]};
}
const path=(d:string,fill:string,stroke='none',width=1)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const oval=(x:number,y:number,rx:number,ry:number,fill:string,opacity=1)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" opacity="${opacity}"/>`;

/** Facial features share a consistent geometry in avatar, selfie, and full body illustrations. */
function face(d:PersonDesign,expression:Expression):string {
  const h=identityHash(d.key),wide=d.style==='short'||d.style==='swept';
  let a='';
  if(d.style==='long'||d.style==='bob'||d.style==='tied'){
    a+=path(d.style==='long'?'M23 33 Q18 5 51 4 Q82 4 81 38 L85 104 Q64 116 24 104 Q15 77 23 33Z':
      d.style==='bob'?'M22 35 Q19 5 51 5 Q83 5 81 40 L79 80 Q58 94 22 80Z':
      'M25 34 Q18 6 49 5 Q80 2 80 35 L80 71 Q65 86 22 76Z',d.hair);
    if(d.style==='tied')a+=oval(79,59,13,24,d.hair)+path('M77 45 Q94 64 85 80','none',d.hairLight,2);
  }
  a+=path('M39 69 L61 69 L64 87 Q50 98 36 87Z',d.shade)+path('M41 74 Q49 82 59 74 L60 85 Q49 91 39 85Z',d.skin);
  a+=oval(25,47,5.5,9,d.shade)+oval(75,47,5.5,9,d.shade)+path(`M27 26 Q30 11 49 11 Q72 10 74 31 L73 49 Q71 66 60 75 Q50 82 40 75 Q29 66 27 49Z`,d.skin,'#9f746b',.8);
  a+=path('M31 57 Q35 69 46 75 Q35 73 31 65Z',d.shade)+path('M67 29 Q75 39 72 52 Q70 66 60 73 Q67 62 67 45Z',d.shade);
  a+=oval(36,57,6,3,'#e49488',.28)+oval(64,57,6,3,'#e49488',.28)+path('M49 43 Q47 53 49 56 L53 56','none','#ba8878',1.05);
  const eyes=h%2===0?4.4:3.8;
  for(const x of [39,61]){
    a+=path(`M${x-8} 44 Q${x} 37 ${x+8} 44 Q${x} 50 ${x-8} 44Z`,'#fff9f0','#54434a',1.1)
      +oval(x+(wide?0:1),44,3.5,eyes,d.eye)+oval(x+.3,44.2,1.8,3,'#292b35')
      +oval(x-1.1,42.6,1.15,1.15,'#fffaf3')+path(`M${x-7} 36 Q${x} ${h%3===0?31:33} ${x+7} 36`,'none',d.hair,1.65);
  }
  a+=expression==='laugh'||expression==='singing'
    ?path(expression==='singing'?'M44 63 Q50 60 56 63 Q59 74 50 75 Q42 72 44 63Z':'M41 62 Q50 66 59 62 Q57 73 50 73 Q43 72 41 62Z','#814c51')+path('M44 64 Q50 65 56 64 L55 67 Q50 68 45 67Z','#fff4e5')
    :path(expression==='smile'?'M42 63 Q50 69 58 62':'M44 64 Q50 65 56 64','none','#9c5f63',1.55)+path('M47 69 Q50 70 53 69','none','#d6a194',.85);
  if(d.glasses)a+=path('M29 39 Q39 36 48 39 L47 49 Q38 54 30 49Z M52 39 Q62 36 71 39 L70 49 Q61 54 53 49Z M48 42 Q50 40 52 42','none','#5b5663',1.5);
  if(d.style==='short')a+=path('M26 38 Q17 19 34 8 Q50 -1 69 10 Q84 19 75 40 L71 27 Q61 21 57 30 Q47 20 39 31 L31 25Z',d.hair)+path('M31 18 Q43 8 55 13 M47 13 Q58 9 68 17','none',d.hairLight,2.2);
  else if(d.style==='swept')a+=path('M24 40 Q17 15 35 9 Q60 -5 78 16 Q84 27 75 41 L70 24 Q56 37 31 29Z',d.hair)+path('M29 20 Q46 17 60 8 M39 26 Q58 23 68 14','none',d.hairLight,2.5);
  else if(d.style==='bob')a+=path('M24 55 Q15 19 35 9 Q60 -2 76 20 Q82 40 78 61 L72 67 L72 31 Q63 33 57 23 Q44 39 29 33 L29 63Z',d.hair)+path('M29 26 Q34 12 47 11 M58 11 Q69 13 75 28','none',d.hairLight,2.2);
  else a+=path('M24 46 Q17 18 33 8 Q48 -1 64 9 Q82 18 77 47 L71 32 Q60 31 55 20 Q47 36 28 35Z',d.hair)+path('M30 22 Q40 10 53 10 M61 13 Q72 18 75 29','none',d.hairLight,2.2);
  if(d.style==='long')a+=path('M25 42 Q21 74 28 90 L37 94 Q28 74 31 53Z M75 42 Q80 72 71 95 L63 96 Q71 74 69 53Z',d.hair)+path('M27 52 Q24 77 31 86 M75 49 Q77 74 70 87','none',d.hairLight,1.9);
  if(!wide)a+=oval(26,56,1.5,2.4,'#e4b96e')+oval(74,56,1.5,2.4,'#e4b96e');
  return `<g data-illustrated-face="${h}">${a}</g>`;
}

export function portrait(d:PersonDesign, x:number,y:number,scale:number, expression:Expression='smile', clothing=d.clothing):string {
  const a=path('M4 132 L11 105 Q16 89 38 84 Q50 98 62 84 Q84 88 90 106 L98 132Z',clothing,'#4b4c59',.9)
    +path('M38 84 Q50 98 62 84 L67 90 Q50 105 33 90Z','#f5e9d9')+path('M12 113 Q22 110 30 108 L29 132 L7 132Z','#26364d22')
    +path('M70 108 Q82 111 90 118 L94 132 L71 132Z','#26364d22')
    +path('M19 115 L24 101 M79 101 L85 119','none','#ffffff35',2)
    +face(d,expression);
  return `<g transform="translate(${x} ${y}) scale(${scale}) translate(-50 0)">${a}</g>`;
}

/** Full-body figures are reserved for genuine wide shots, never featureless foreground silhouettes. */
export function fullPerson(d:PersonDesign,x:number,y:number,scale:number,pose:'stand'|'walk'|'run'='stand',clothing=d.clothing):string {
  const stride=pose==='run'?18:pose==='walk'?10:0;
  const legs=path(`M38 127 L49 127 L${46-stride} 177 L${35-stride} 177Z`,'#475362')+
    path(`M51 127 L62 127 L${64+stride} 177 L${53+stride} 177Z`,'#5e6876')+
    path(`M${35-stride} 175 L${46-stride} 175 L${50-stride} 183 L${29-stride} 183Z M${53+stride} 175 L${64+stride} 175 L${71+stride} 183 L${52+stride} 183Z`,'#f2e6d7','#535663',1);
  const arms=path(`M18 105 Q9 123 ${22-stride/2} 142 L${28-stride/2} 138 L29 112 M82 105 Q91 122 ${78+stride/2} 140 L${72+stride/2} 137 L71 112Z`,d.skin,'#9f746b',.8);
  return `<g transform="translate(${x} ${y}) scale(${scale}) translate(-50 0)">${oval(50,182,28,4,'#273641',.19)}${legs}${arms}${path('M24 93 Q32 84 39 83 Q50 95 61 83 Q72 86 76 93 L82 109 L68 116 L66 136 L34 136 L32 116 L18 109Z',clothing,'#586170',1)}${path('M39 85 Q50 98 61 85','none','#f5e9d9',3)}${face(d,'smile')}</g>`;
}
