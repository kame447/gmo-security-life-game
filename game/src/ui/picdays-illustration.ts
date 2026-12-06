import { identityHash, type PicdaysScene } from '../phone/picdays-catalog';
import { fullPerson, personDesign, portrait } from './picdays-portrait';

const R=(x:number,y:number,w:number,h:number,fill:string,rx=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" fill="'+fill+'"/>';
const E=(x:number,y:number,rx:number,ry:number,fill:string,opacity=1)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+fill+'" opacity="'+opacity+'"/>';
const P=(d:string,fill:string,stroke='none',width=1)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'" stroke-linecap="round" stroke-linejoin="round"/>';
const G=(x:number,y:number,scale:number,art:string,rotation=0)=>'<g transform="translate('+x+' '+y+') rotate('+rotation+') scale('+scale+')">'+art+'</g>';
const N=(n:number,draw:(i:number)=>string)=>Array.from({length:n},(_,i)=>draw(i)).join('');
const palette=['#b66c74','#5a9090','#cb9e54','#7f72a9','#6487a7','#8aa16a','#b87c54','#536f80'];
const stroke='#564c50';

export function illustratedScene(scene:PicdaysScene,seed:number,caption:string,key:string):string {
  const h=identityHash(scene+'|'+seed+'|'+key), pick=(n:number,salt=0)=>(h>>>salt)%n;
  const variant=pick(3,3), accent=palette[pick(palette.length,9)];
  const evening=/夕方|夕焼け|夜/.test(caption)||scene==='sunset'||scene==='sea-sunset'||scene==='night-street';
  const morning=/朝/.test(caption)||scene==='sky-dawn';
  const light=evening?'#ffc38e':morning?'#f9e6bb':'#fff6dc';
  const far=evening?'#9a8da5':'#8cb3bb';
  const near=evening?'#566c68':'#618d71';
  const person=personDesign(key), companion=personDesign(key+'-companion');
  const id='art'+h.toString(36);
  const grad=(name:string,stops:string[],radial=false)=>{
    const tag=radial?'radialGradient':'linearGradient';
    return '<'+tag+' id="'+id+name+'"'+(radial?' cx="38%" cy="32%" r="78%"':' x1="0" y1="0" x2="0" y2="1"')+'>'+stops.map((color,i)=>'<stop offset="'+(i/(stops.length-1)*100)+'%" stop-color="'+color+'"/>').join('')+'</'+tag+'>';
  };
  const url=(name:string)=>'url(#'+id+name+')';
  const defs='<defs>'+grad('sky',evening?['#798fb8','#e9a2ac','#ffddac']:morning?['#96bbd4','#f3d5bf','#fff0c8']:['#77afd0','#bedee6','#f8f1d9'])+
    grad('ground',[evening?'#779777':'#a1c391',near])+grad('wood',['#e2bd91','#bd916f','#95735c'])+
    grad('wall',['#f2e5d5','#c6bab2'])+grad('paper',['#fffdf2','#f1dfc6'])+
    grad('ceramic',['#ffffff','#e8dfd3','#bfb8b4'],true)+grad('water',evening?['#d8a5ae','#8c99b5','#596f93']:['#b1d9dd','#72adb8','#508a9e'])+
    grad('shade',['#1d294200','#1d294260'])+grad('stage',['#3c385a','#635376','#302e48'])+
    grad('skinlight',['#fff8e800','#ffcf9d50'],true)+grad('leaf',['#a8c78e','#547e64'],true)+'</defs>';

  const cloud=(x:number,y:number,s:number)=>G(x,y,s,P('M-24 8 Q-29 1 -18 -4 Q-16 -16 -4 -12 Q4 -24 16 -12 Q30 -13 33 0 Q43 4 35 11 Q4 18 -24 8Z','#fff9ed')+P('M-21 9 Q1 14 33 7 Q30 13 7 16Z','#dce6e5'));
  const sky=()=>R(0,0,160,160,url('sky'))+E(variant===0?119:38,evening?58:34,13,13,light,.95)+cloud(36,26,.73)+cloud(112,44,.53)+P('M0 86 Q22 60 47 78 Q72 50 97 75 Q129 60 160 83 V160 H0Z',far)+P('M0 102 Q30 81 61 96 T126 89 T160 94 V160 H0Z',near);
  const grass=()=>P('M0 95 Q38 86 80 98 T160 93 V160 H0Z',url('ground'))+N(23,i=>P('M'+((i*37+h)%157)+' '+(116+i%5*9)+' l2 -3 m-2 3 l-2 -2','none',i%2?'#597f62':'#c0d1a0',.65));
  const tree=(x:number,y:number,s:number)=>G(x,y,s,P('M-5 74 Q4 42 -5 21 L5 20 Q9 46 8 74Z','#947158','#6d594d',.8)+P('M2 49 Q-4 39 -17 30 M4 42 L17 24','none','#8e7055',3)+E(1,79,25,5,'#405f58',.24)+P('M-26 33 Q-38 16 -22 1 Q-23 -17 -5 -20 Q13 -24 22 -10 Q40 -7 36 11 Q48 29 27 37 Q2 49 -26 33Z',url('leaf'))+E(-13,3,16,12,'#c0d39a',.7)+E(9,-6,17,10,'#d1dbab',.42)+N(10,i=>P('M'+(-22+i*5)+' '+(17+(i%3)*4)+' q5 -4 9 0','none','#b3ca91',.8)));
  const flower=(x:number,y:number,color:string,s=1,bud=false)=>G(x,y,s,P('M0 15 Q3 6 0 -4 M1 9 Q-7 3 -9 5 Q-8 10 1 12 M1 7 Q7 0 10 2 Q8 8 1 10Z','#709a68','#507a5c',.55)+(bud?P('M-5 -4 Q-4 -16 2 -15 Q10 -9 4 -3Z',color):N(5,i=>G(0,-3,1,E(0,-4,3.2,6.2,color),i*72))+E(0,-3,2.9,2.9,'#e0ab55')));
  const foliage=(count=14)=>N(count,i=>flower((i*29+7)%158,113+(i*13)%42,['#ecb3c1','#f5e5d2','#e7c575','#b9a7d2'][i%4],.6+(i%4)*.2));
  const wood=()=>R(0,0,160,160,url('wood'))+N(7,i=>P('M0 '+(i*25+7)+' Q40 '+(i*25+3)+' 90 '+(i*25+9)+' T160 '+(i*25+6),'none','#926e57',.65))+P('M0 0 H160 V11 L0 29Z','#fff3d5')+E(110,139,70,13,'#4e3831',.12);
  const window=(x:number,y:number,w:number,hh:number)=>R(x-3,y-3,w+6,hh+6,'#887e75',3)+R(x,y,w,hh,url('sky'),2)+P('M'+x+' '+(y+hh*.8)+' Q'+(x+w*.3)+' '+(y+hh*.45)+' '+(x+w*.55)+' '+(y+hh*.7)+' T'+(x+w)+' '+(y+hh*.64)+' V'+(y+hh)+' H'+x+'Z',far)+R(x+w/2-1,y,2,hh,'#e8e1ce')+R(x,y+hh*.5,w,2,'#e8e1ce')+P('M'+(x+3)+' '+(y+3)+' h'+(w*.25)+' l-'+(w*.2)+' '+(hh*.75)+' h-'+(w*.15)+'Z','#fff8ea70');
  const room=()=>R(0,0,160,160,url('wall'))+window(9,8,64,73)+P('M0 92 Q80 86 160 92 V160 H0Z',url('wood'))+P('M0 91 H160','none','#9e8272',2);
  const book=(x:number,y:number,s:number,c:string,open=true,rot=0)=>G(x,y,s,(open?P('M-45 -34 Q-20 -41 0 -27 Q20 -41 45 -34 V35 Q20 29 0 40 Q-21 29 -45 35Z',c)+P('M-42 -37 Q-17 -40 0 -28 Q19 -41 42 -37 V32 Q20 26 0 37 Q-20 26 -42 32Z',url('paper'),'#bca18a',.8)+P('M0 -28 V36','none','#cbbba5',1.25)+N(6,i=>P('M-35 '+(-25+i*9)+' Q-18 '+(-27+i*9)+' -5 '+(-21+i*9)+' M5 '+(-21+i*9)+' Q20 '+(-27+i*9)+' 35 '+(-25+i*9),'none','#aeaaa3',1)):R(-35,-44,70,88,c,3)+R(-31,-40,63,80,'#f7e6c9',2)+R(-34,-43,69,77,c,3)+R(-25,-30,50,19,'#f4e1c9',2)+P('M-18 -24 H18 M-12 -19 H12','none','#826e6b',1.5)+P('M-28 20 Q-3 -6 12 10 T28 18 V32 H-28Z','#b5c9b0')) ,rot);
  const coffee=(x:number,y:number,s:number)=>G(x,y,s,E(0,28,38,10,'#664c41',.23)+E(0,0,42,31,url('ceramic'))+P('M23 -9 Q47 -15 42 6 Q40 22 24 13','none','#faf1e5',6)+E(0,0,28,23,'#ac7851')+E(-3,-3,24,18,'#c59567')+P('M-18 -8 Q-13 -20 -3 -8 Q8 -20 15 -8 Q20 4 -3 14 Q-23 4 -18 -8Z','#f9e6c8')+P('M-3 -9 Q-7 2 -3 13 M-15 -4 Q-3 0 9 -5','none','#ba895f',1.25));
  const plate=(x:number,y:number,s:number)=>G(x,y,s,E(0,12,66,50,'#694b3c',.19)+E(0,0,66,50,url('ceramic'))+E(0,0,53,40,'#e4dbcc')+E(0,-1,49,36,'#fff8e8'));
  const berry=(x:number,y:number,s=.8)=>G(x,y,s,P('M-7 -2 Q-7 -9 0 -8 Q8 -10 9 -2 Q6 10 0 13 Q-7 7 -7 -2Z','#ce5f69','#a64b57',.7)+P('M-7 -6 L0 -11 L8 -7 L3 -3 L-2 -5Z','#5e8f61')+N(5,i=>E(-4+(i%3)*4,i*2-1,.65,1,'#f6d59c')));
  const salad=(x:number,y:number,s:number)=>G(x,y,s,N(8,i=>G(-15+(i*13)%34,-8+(i*9)%20,.8,P('M-9 0 Q-14 -10 -5 -12 Q4 -14 9 -7 Q17 -2 8 7 Q-4 12 -9 0Z',i%2?'#91b36b':'#668e5e')+P('M-7 3 Q2 -1 6 -7','none','#d1d69c',.7),i*41))+E(8,5,5,4,'#c65c51')+E(-11,-3,4.5,4,'#d9795d'));
  const cupIce=(x:number,y:number,s:number)=>G(x,y,s,E(0,38,25,7,'#705c54',.2)+P('M-22 -36 Q0 -43 22 -36 L17 36 Q0 43 -17 36Z','#e0e7e6','#b6c7c6',1)+P('M-19 -19 Q0 -24 19 -19 L15 34 Q0 39 -15 34Z','#c29561')+N(5,i=>G(-11+(i*9)%20,-24+(i%3)*13,.9,R(-6,-6,12,12,'#f9eee0b0',3),i*17))+E(0,-36,22,5,'#ecf0eb')+P('M5 -37 L10 -65 L23 -65','none','#dc8c74',3)+P('M-16 -28 L-12 29','none','#fffdf2',2));
  const building=(x:number,y:number,w:number,hh:number,col:string)=>G(x,y,1,R(0,0,w,hh,col,1)+P('M0 0 H'+w+' V7 H0Z','#77717a')+N(Math.max(1,Math.floor(w/18)),i=>R(7+i*18,15,11,18,'#688da1',1)+R(8+i*18,16,3,15,'#b6d3d9',1))+R(3,hh-30,w-6,12,accent,2)+R(5,hh-16,w-10,16,'#667e82',1)+P('M'+w+' 4 l5 -3 v'+(hh-1)+' h-5Z','#7f7b7a80'));
  const shelf=(x:number,y:number,w:number,hh:number)=>G(x,y,1,R(0,0,w,hh,'#b58e70',2)+N(3,j=>R(4,4+j*(hh-8)/3,w-8,(hh-8)/3-4,'#695d57',1)+N(9,i=>R(6+i*(w-12)/9,10+j*(hh-8)/3+(i%3)*2,(w-16)/9,(hh-8)/3-13-(i%3)*2,palette[(i+j+variant)%palette.length],.7)+R(7+i*(w-12)/9,14+j*(hh-8)/3,3,2,'#f1dbb9'))+R(2,(j+1)*(hh-8)/3,w-4,3,'#d3b18b')));
  const dog=(x:number,y:number,s:number,cat=false,sleep=false)=>G(x,y,s,E(0,39,43,13,'#55483f',.18)+P('M17 17 Q37 7 42 -14 Q50 -8 44 7 Q39 24 22 29Z',cat?'#8e8e9c':'#b18b68')+E(0,20,33,30,cat?'#a4a1ad':'#cda780')+E(-13,38,12,7,'#f3e4ce')+E(13,38,12,7,'#f3e4ce')+
    (cat?P('M-32 -12 L-34 -43 L-12 -29 M13 -29 L34 -43 L32 -12Z','#9696a1',stroke,.8)+P('M-28 -19 L-29 -35 L-19 -26 M19 -26 L29 -35 L28 -19Z','#d3a9b4'):E(-30,-7,12,24,'#a27b61')+E(30,-7,12,24,'#a27b61'))+
    P('M-32 -8 Q-32 -34 0 -35 Q32 -34 32 -8 Q32 20 0 21 Q-32 20 -32 -8Z',cat?'#a4a1ad':'#cda780',stroke,.8)+E(0,9,22,14,cat?'#e0dce0':'#f0d5b7')+
    (sleep?P('M-21 -5 Q-16 0 -10 -5 M10 -5 Q16 0 21 -5','none','#54474b',2):E(-15,-5,5,7,'#4a4147')+E(15,-5,5,7,'#4a4147')+E(-16,-7,1.8,1.8,'#fff9ee')+E(14,-7,1.8,1.8,'#fff9ee'))+
    P('M-5 5 Q0 2 5 5 Q3 11 0 11 Q-3 11 -5 5Z','#58434b')+P('M0 11 Q-3 16 -8 13 M0 11 Q3 16 8 13','none','#785a54',1.2)+(cat?P('M-13 7 L-39 2 M-13 12 L-40 14 M13 7 L39 2 M13 12 L40 14','none','#77717b',.7):''));
  const ball=(x:number,y:number,s:number)=>G(x,y,s,E(0,4,19,18,'#415f55',.2)+E(0,0,18,18,'#fbf4e4')+P('M0 -9 L9 -3 L6 8 L-6 8 L-9 -3Z','#485361')+P('M0 -9 L0 -17 M9 -3 L17 -5 M6 8 L10 15 M-6 8 L-10 15 M-9 -3 L-17 -5','none','#788086',1.3));
  const stadium=()=>R(0,0,160,160,url('sky'))+P('M0 44 Q80 69 160 44 V93 Q80 110 0 93Z','#6f8292')+N(36,i=>E((i*29)%160,56+(i*11)%25,2,1.7,palette[i%8]))+P('M0 84 Q80 98 160 84 V160 H0Z','#77a475')+P('M0 112 Q80 119 160 112 M80 96 V160','none','#f1efd8',1.7)+E(80,130,22,9,'#e5ead8')+E(80,130,20,7,'#78a675');
  const portraitOf=(x:number,y:number,s:number,expression:'smile'|'laugh'|'calm'|'singing'='smile',shirt=person.clothing)=>portrait(person,x,y,s,expression,shirt);
  let a='';
  switch(scene){
    case 'park-bench':case 'park-play':case 'park-path':case 'park-shade':case 'park-picnic':case 'park-friends':
      a=sky()+grass()+tree(21,34,1.1)+tree(135,46,.84)+P('M71 89 Q100 95 88 119 Q78 140 150 160 H25 Q47 132 60 117 Q80 100 71 89Z','#dfc9ac','#c4ac90',.8)+foliage(9);
      if(scene==='park-bench'||scene==='park-shade'){
        a+=E(57,139,44,8,'#4a6959',.28)+P('M20 110 L24 87 H91 L97 110Z','#b78761',stroke,1)+P('M22 104 H94 M23 96 H92','none','#815c4a',1.5)+P('M27 112 L24 139 M90 112 L95 139','none','#4f5960',3)+R(20,110,79,8,'#ca9d72',2);
        if(scene==='park-shade')a+=tree(5,12,1.65)+P('M0 141 Q32 113 116 155 L160 160 H0Z','#486a6327');
      }else if(scene==='park-play'){
        a+=P('M20 135 L42 57 H115 L139 135 M42 57 L115 57','none','#aa7a65',4)+P('M65 59 L69 107 M92 59 L88 107','none','#696f78',1.8)+P('M63 107 Q79 112 94 107 L91 114 H66Z','#d6a24f')+fullPerson(person,109,78,.38,'walk');
      }else if(scene==='park-picnic'){
        a+=P('M16 120 L85 88 L147 125 L96 158Z','#e9b7b5','#f5e4d3',1)+P('M33 113 L116 142 M54 103 L136 132 M35 133 L105 99 M54 145 L123 109','none','#f9d9ca',3)+G(73,126,.38,plate(0,0,1)+salad(0,0,1))+R(104,112,24,25,'#be9773',4)+P('M107 113 Q116 91 125 113','none','#a77e59',3);
      }else if(scene==='park-friends'){
        a+=portrait(companion,109,42,.91,'laugh','#d5a86d')+portraitOf(57,33,1.01,'laugh');
        a+=P('M9 151 Q24 120 39 122 L55 143 L39 160 H0Z',person.skin)+P('M13 134 Q31 124 36 135','none',person.shade,1.3);
      }else{
        a+=fullPerson(person,91,78,.43,'walk')+P('M2 152 Q20 132 46 147','none','#c9d5a1',2);
      }break;
    case 'garden':case 'flower-close':case 'bouquet':case 'flower-buds':case 'flower-field':
      if(scene==='flower-close'||scene==='flower-buds'){
        a=R(0,0,160,160,'#7b9b81')+N(14,i=>E((i*49)%165,(i*31)%168,18+i%4*7,14+i%3*4,i%2?'#bbd5ac':'#527f67',.56))+P('M21 160 Q74 93 79 59 M132 160 Q108 125 119 97','none','#5b815c',3);
        a+=flower(80,58,scene==='flower-buds'?'#e8aebf':'#f5d6df',4.2,scene==='flower-buds')+flower(125,109,'#e3ba84',1.9,scene==='flower-buds')+flower(27,130,'#f7e6cf',1.6);
      }else if(scene==='bouquet'){
        a=wood()+P('M27 65 Q79 46 133 65 L107 154 H59Z','#f3e0c8','#c4a78e',1.2)+P('M31 68 L85 135 L128 68','none','#d6bda6',1)+N(11,i=>flower(39+i*8,35+(i*13)%32,['#eebbc6','#f7e7c9','#d8b7df','#e4c26e'][i%4],1.6))+P('M52 118 Q83 130 113 116 L112 125 Q83 137 54 126Z',accent)+P('M81 125 Q58 108 61 135 Q69 143 81 126 Q105 104 104 132 Q99 140 81 126Z',accent);
      }else{
        a=sky()+grass()+tree(17,33,.82)+tree(139,43,.66)+P('M0 124 Q81 105 160 117 V160 H0Z','#a1b380')+foliage(scene==='flower-field'?25:19)+P('M0 150 Q74 146 160 152','none','#f5e3be',5);
      }break;
    case 'street':case 'storefront':case 'night-street':case 'street-alley':case 'street-market':case 'shopping-arcade':case 'news':
      a=R(0,0,160,160,url('sky'))+P('M0 99 L160 96 V160 H0Z','#a6aaa7')+P('M0 120 Q82 107 160 117 L160 128 Q82 116 0 133Z','#dbcfb9')+
        building(-10,27,54,82,'#dfb8a2')+building(47,39,59,71,'#e6d4b7')+building(111,17,61,91,'#bfc8c3')+P('M0 143 H160','none','#f4edcf',2);
      if(scene==='storefront'||scene==='shopping-arcade'||scene==='street-market'){
        a+=R(29,43,103,18,'#fbedd6',3)+P('M41 53 H120','none','#877779',1.8)+N(10,i=>P('M'+(26+i*11)+' 61 h11 l3 15 h-14Z',i%2?'#f4e5d0':accent))+R(30,78,57,34,'#668c94',2)+R(34,82,49,12,'#b6d1d3',2)+R(91,78,36,36,'#8f705f',2)+R(95,82,27,22,'#d9c5ab',2);
        if(scene==='shopping-arcade')a+=P('M0 18 Q80 -14 160 18 M0 25 Q80 0 160 25','none','#f2e1c4',5)+N(8,i=>P('M'+(i*23)+' 2 L'+(i*23)+' 23','none','#c0b7ad',2));
        if(scene==='street-market')a+=N(4,i=>G(22+i*38,97,.63,R(-20,0,40,36,'#b59473',2)+P('M-25 0 L-18 -16 H18 L25 0Z',palette[i])+N(3,j=>E(-11+j*11,7,5,5,['#cd7658','#e3b95b','#92b176'][j]))));
      }else if(scene==='street-alley'){
        a=R(0,0,160,160,url('sky'))+P('M0 12 L55 45 L63 102 L0 160Z','#d6b6a0')+P('M160 4 L108 40 L95 107 L160 160Z','#b1bfc0')+P('M63 102 L95 107 L160 160 H0Z','#bdb7ae')+window(8,29,28,45)+window(122,31,24,51)+P('M55 45 L61 94 M108 40 L97 94','none','#a29d95',2)+tree(74,66,.45);
      }else if(scene==='news')a+=P('M22 123 Q80 99 138 123 L124 147 H36Z','#c7a990')+E(80,125,49,13,'#779b73')+N(9,i=>flower(41+i*9,122,['#e6b4c1','#e9cd88','#f8ead3'][i%3],.66));
      if(scene==='night-street')a+=R(0,0,160,160,'#2c365f35')+N(4,i=>E(22+i*37,76,10,4,'#f7c584',.5))+P('M8 137 L42 143 M101 130 L143 136','none','#d4a681',2);
      a+=fullPerson(personDesign(key+'-pedestrian'),37,87,.32,'walk')+fullPerson(companion,128,101,.23,'walk');break;
    case 'notebook':case 'desk':case 'study-class':case 'study-break':case 'book-close':case 'bookshelf':case 'book-library':case 'book-mark':case 'book-night':
      if(scene==='bookshelf'||scene==='book-library'){
        a=R(0,0,160,160,url('wall'))+shelf(2,9,75,135)+shelf(83,9,75,135)+P('M0 144 H160 V160 H0Z','#b5a190');
        if(scene==='book-library')a+=portraitOf(103,66,.83,'calm','#a68a76')+book(108,136,.62,'#7a9e97',true,-10);
      }else if(scene==='study-class'){
        a=room()+R(88,13,65,34,'#788c7d',3)+P('M97 22 H143 M97 29 H135 M97 36 H124','none','#dee3d4',1.5)+portraitOf(62,27,.96,'calm')+book(98,122,.67,accent,true,-5)+R(0,141,160,19,'#caac8b',2);
      }else if(scene==='study-break'){
        a=room()+portraitOf(57,28,1.02,'smile')+book(106,133,.6,accent,true,-12)+coffee(41,139,.36);
      }else{
        a=wood()+book(variant===1?69:83,81,variant===2?1.22:1.12,accent,scene!=='book-close',variant===1?-9:5)+G(131,66,1,P('M-3 -34 H3 V31 L0 39 L-3 31Z','#7392a2')+R(-3,-34,6,9,'#dfcbaa',1)+P('M-3 31 L0 39 L3 31Z','#b7a08a'),17);
        if(scene==='desk')a+=R(8,9,35,19,'#b0c2ab',3)+R(12,13,27,11,'#f3e8ce',2)+coffee(130,24,.29);
        if(scene==='book-mark')a+=P('M91 43 L99 43 L103 120 L98 115 L94 121Z','#bd7589');
        if(scene==='book-night')a+=R(0,0,160,160,'#4c477d39')+E(52,33,45,40,'#f5ca7950')+P('M12 4 H42 L52 37 H2Z','#e6c58c')+P('M27 36 V65 H11','none','#9a8274',3);
      }break;
    case 'bento':case 'pasta':case 'cooking':case 'food-set':case 'food-kitchen':case 'food-pot':
      a=wood();
      if(scene==='bento'){
        a+=R(12,24,136,116,'#8c6556',8)+R(17,29,126,106,'#48494c',6)+R(22,34,58,95,'#eee4d0',4)+N(40,i=>E(27+(i*13)%48,39+(i*17)%83,2,1,'#fff7e6'))+E(52,79,10,9,'#bf5f5d')+salad(110,59,1)+R(86,79,51,49,'#d5b16c',4)+N(4,i=>R(90,83+i*10,43,7,'#f2d28a',2));
      }else if(scene==='food-pot'){
        a+=E(80,97,63,50,'#4e4140',.2)+E(80,81,63,50,'#77818b')+E(80,81,54,42,'#aa775a')+N(13,i=>E(45+(i*19)%70,57+(i*13)%50,9,6,['#ecc68c','#d88064','#9bb677','#ead6b6'][i%4]))+P('M18 67 Q-1 66 8 91 L18 92 M142 67 Q161 66 152 91 L142 92','none','#5f6875',7)+N(3,i=>P('M'+(58+i*20)+' 51 Q'+(47+i*20)+' 39 '+(58+i*20)+' 29 T'+(58+i*20)+' 8','none','#f9f2e1b0',3));
      }else if(scene==='food-kitchen'){
        a=room()+portraitOf(54,23,.91,'smile','#94aa90')+P('M19 104 Q56 96 89 107 L89 160 H21Z','#e9d4b7')+P('M27 108 L75 154 M77 108 L37 154','none','#c9b39e',2)+plate(110,119,.59)+salad(110,118,.65)+P('M6 118 Q30 103 42 111 L49 122 Q29 131 17 141Z',person.skin);
      }else {
        a+=plate(80,82,1);
        if(scene==='pasta'){
          a+=N(30,i=>P('M'+(48+(i*13)%62)+' '+(61+(i*17)%43)+' q12 -13 21 -2 t-14 9 t11 8','none',i%3===0?'#c88b42':i%3===1?'#e1b657':'#f3d27f',2.5))+N(9,i=>E(50+(i*17)%60,59+(i*11)%49,4+i%2,3.5,'#cf6551'))+N(6,i=>G(53+(i*13)%54,63+(i*17)%39,.65,P('M-8 3 Q-7 -9 8 -6 Q9 5 -8 3Z','#739954')+P('M-8 3 L6 -5','none','#d0d7a0',.8),i*40));
        }else{
          a+=P('M36 63 Q48 45 73 54 Q88 64 79 88 Q64 103 43 91Z','#bd7950','#8e654e',1)+N(5,i=>P('M'+(43+i*6)+' 60 Q'+(49+i*6)+' 75 '+(45+i*6)+' 88','none','#e1aa77',2))+salad(109,71,1.04)+E(77,111,25,12,'#eddfc5');
          if(scene==='food-set')a+=E(131,16,22,16,'#e5d8bd')+E(131,15,17,11,'#b08561')+N(5,i=>E(120+i*5,16+i%2*4,2.5,1.5,'#dbc7a5'));
        }
      }
      if(scene!=='food-pot'&&scene!=='food-kitchen')a+=G(12,9,1,P('M0 0 L4 126 M7 0 L10 126','none','#75645c',2.5),-9);break;
    case 'coffee':case 'cake':case 'cafe-window':case 'iced-drink':case 'cafe-reading':
      if(scene==='cafe-window'||scene==='cafe-reading'){
        a=room()+P('M0 98 H160','none','#8f7868',4)+coffee(49,126,.71);
        if(scene==='cafe-reading')a+=portraitOf(113,28,.9,'calm')+book(112,138,.64,accent,true,-12);
        else a+=book(113,126,.72,accent,false,12)+P('M0 22 Q34 38 0 82Z','#f3eadca0');
      }else if(scene==='iced-drink')a=wood()+cupIce(79,89,1.2)+P('M18 128 L52 118 L64 150 L26 156Z','#ede4d6')+E(125,109,16,9,'#b58d6d',.3)+E(125,105,15,9,'#f1c87d')+E(125,105,11,6,'#f9e1ad');
      else if(scene==='cake'){
        a=wood()+plate(80,85,1)+P('M40 62 L91 41 L126 70 L75 94Z','#fff0df','#d4b7a5',.85)+P('M40 62 L75 94 V126 L40 96Z','#d0a27a')+P('M75 94 L126 70 V102 L75 126Z','#dfb492')+P('M40 76 L75 107 L126 83 V91 L75 115 L40 84Z','#fff2dd')+berry(82,60,1.15)+berry(98,65,.7)+P('M133 109 L151 142','none','#b3b6b8',3)+P('M129 101 L137 115 M133 99 L141 112 M137 98 L144 109','none','#b3b6b8',1.6);
      }else a=wood()+coffee(79,77,1.22)+P('M8 118 L45 111 L55 153 L18 159Z','#f3e9dc')+G(130,80,1,P('M0 0 V45','none','#aeb8ba',3)+E(0,-5,5.5,10,'#c6d0d0'),-16);break;
    case 'clouds':case 'sunset':case 'blue-sky':case 'sky-rays':case 'sky-dawn':
      a=R(0,0,160,160,url('sky'))+E(variant===1?42:113,evening?83:48,scene==='sunset'?20:13,scene==='sunset'?20:13,light)+cloud(45,37,1.15)+cloud(115,63,.96)+cloud(21,81,.65)+P('M0 124 Q35 88 73 116 Q108 97 160 121 V160 H0Z',far)+P('M0 143 Q30 121 77 140 T160 129 V160 H0Z',near);
      if(scene==='sky-rays')a+=N(5,i=>P('M78 33 L'+(i*40-7)+' 160 H'+(i*40+13)+'Z','#fff5d02b'))+cloud(79,37,1.45);
      if(scene==='sky-dawn')a+=P('M0 146 L21 131 L32 140 L44 125 L59 136 L73 130 L90 150Z','#778a8a')+N(4,i=>P('M'+(30+i*31)+' '+(72+i%2*8)+' q4 -4 8 0 q4 -4 8 0','none','#657a88',1.25));break;
    case 'train-platform':case 'train-window':case 'train-exterior':case 'train-interior':case 'train-station':
      if(scene==='train-window'||scene==='train-interior'){
        a=R(0,0,160,160,'#c8bbb0')+window(13,7,134,109)+P('M0 121 H160 V160 H0Z','#d4ccc2')+P('M8 128 Q32 121 58 131 L64 160 H0Z','#7e96a8')+P('M152 128 Q128 121 102 131 L96 160 H160Z','#7e96a8')+R(0,113,160,9,'#88888c',3);
        if(scene==='train-interior')a+=portraitOf(57,58,.77,'smile')+P('M89 144 L134 144 L144 160 H80Z','#bfaa91')+cupIce(115,135,.3);
      }else if(scene==='train-station'){
        a=sky()+P('M0 114 H160 V160 H0Z','#bfbab2')+R(17,46,126,68,'#e1d2bc',4)+P('M12 48 L36 18 H122 L148 48Z','#7894a4')+R(31,56,98,13,'#6c899a',3)+P('M43 62 H117','none','#f2e7d4',2)+R(58,81,44,34,'#77949b',3)+window(26,80,19,24)+window(116,80,19,24)+fullPerson(person,123,100,.28,'walk');
      }else{
        a=sky()+P('M0 103 L160 90 V160 H0Z','#878e92')+P('M0 140 L160 115 M0 155 L160 130','none','#c7c4b7',3)+N(10,i=>P('M'+(i*19)+' '+(137-i*2.9)+' l7 16','none','#615e61',3))+P('M0 105 L160 84 V116 L0 146Z','#c8bfb0')+P('M0 134 L160 105','none','#eccb69',4)+P('M-6 43 Q20 32 160 40 V102 L-6 108Z','#edf0e7','#768b92',1)+P('M0 80 L160 72 V82 L0 91Z',accent)+N(5,i=>R(7+i*30,51-i*1.1,22,25,'#668c9c',3)+R(10+i*30,54-i*1.1,6,18,'#b7d1d7',2));
        if(scene==='train-platform')a+=P('M0 15 L160 30 V39 L0 23Z','#859497')+P('M19 24 V133 M143 36 V108','none','#879294',4)+fullPerson(companion,120,99,.27,'stand');
      }break;
    case 'football':case 'running':case 'gym':case 'sports-team':case 'sports-break':
      a=scene==='gym'||scene==='sports-break'?room()+R(98,18,49,50,'#8a969d',4)+N(5,i=>R(103+i*8,23,4,38,'#b9c4c7',2))+P('M0 120 H160 M80 92 V160','none','#fff1d8',1.8):stadium();
      if(scene==='football'||scene==='sports-team'){
        a+=portrait(companion,116,49,.76,'laugh','#537a86')+portrait(personDesign(key+'-teammate'),23,50,.7,'smile','#537a86')+portraitOf(75,27,1.13,'smile','#357e87')+P('M53 122 L71 132 L93 121','none','#d8e9dd',3)+ball(112,136,.63);
      }else if(scene==='running'){
        a+=P('M0 108 Q80 90 160 109 V160 H0Z','#be8377')+N(4,i=>P('M'+(i*42-12)+' 106 L'+(i*54-20)+' 160','none','#f5debf',1.5))+fullPerson(person,93,32,.65,'run','#729da8')+G(27,131,.75,P('M-23 1 Q-13 -11 -5 -11 L10 3 L27 7 Q35 13 24 17 H-23Z','#e9e7e0',stroke,.85)+P('M-20 12 H25 M-9 -2 L5 4 M-6 3 L8 8','none','#81949e',1.3),-12);
      }else if(scene==='sports-break')a+=portraitOf(70,22,1.02,'smile','#779da9')+R(117,97,18,52,'#a8cfd8',7)+R(121,91,10,9,'#e9e5d5',2)+R(119,110,14,11,'#e8eee6',2)+P('M108 123 Q117 116 124 128 L127 138 Q111 140 108 123Z',person.skin);
      else a+=fullPerson(person,89,30,.7,'stand','#779da9')+R(20,115,51,10,'#687581',4)+R(16,105,13,30,'#697583',4)+R(65,105,13,30,'#697583',4);break;
    case 'dog':case 'cat':case 'pet-toy':case 'pet-walk':case 'pet-sleep':case 'pet-meal':
      if(scene==='pet-walk')a=sky()+grass()+tree(16,37,.83)+P('M70 99 Q95 115 133 160 H29Z','#dfc9a9')+dog(76,107,.85)+P('M96 113 Q121 69 151 66','none','#be7884',2);
      else{
        a=room()+E(80,126,66,26,'#b7a8b2')+E(80,121,60,21,'#e7d7d1')+N(12,i=>P('M'+(28+i*9)+' 120 l5 3','none','#c2b0ae',.8));
        const isCat=scene==='cat'||(scene==='pet-sleep'&&variant===1);
        a+=dog(scene==='pet-meal'?65:80,scene==='pet-sleep'?95:83,scene==='pet-sleep'?.91:1.15,isCat,scene==='pet-sleep');
        if(scene==='pet-toy')a+=E(131,137,13,11,'#c66d78')+P('M122 131 Q132 132 139 141','none','#f3d1b6',2);
        if(scene==='pet-meal')a+=E(119,130,23,11,'#8da6aa')+E(119,128,18,8,'#657c81')+N(9,i=>E(107+(i*7)%23,125+(i%3)*3,3,2,'#b58967'));
      }break;
    case 'beach':case 'sea-sunset':case 'shells':case 'sea-waves':
      a=R(0,0,160,160,url('sky'))+E(116,61,18,18,light)+P('M0 79 Q80 77 160 79 V160 H0Z',url('water'))+N(12,i=>P('M'+((i*33)%120)+' '+(87+i*4)+' q12 -2 28 0 t24 0','none',evening?'#ecc3ae':'#d8eee8',1.3))+P('M0 135 Q46 112 83 136 T160 131 V160 H0Z','#e4c7a5')+P('M0 134 Q46 111 83 135 T160 130','none','#f6f3dc',3);
      if(scene==='sea-waves')a+=P('M0 116 Q45 77 95 111 Q123 130 160 111 V128 Q123 146 82 123 T0 140Z','#dcebe2')+P('M0 119 Q45 87 93 117 T160 117','none','#fff9e4',2);
      if(scene==='shells')a+=P('M0 104 Q65 110 160 107 V160 H0Z','#dfc5aa')+N(5,i=>G(27+i*26,121+(i%3)*10,.8,P('M-11 1 Q-16 -11 -6 -13 Q0 -18 6 -13 Q17 -12 11 1 L0 9Z','#f4e6d5','#b7a49a',.85)+N(4,j=>P('M0 8 L'+(-9+j*6)+' -10','none','#cbb9a6',.8)),i*19-30));
      if(scene==='sea-sunset')a+=N(5,i=>P('M'+(107-i*4)+' '+(85+i*9)+' h'+(20+i*7),'none','#f9d8a9',2));break;
    case 'concert':
      a=R(0,0,160,160,url('stage'))+N(5,i=>P('M'+(12+i*34)+' 0 L'+(i*32-10)+' 151 H'+(i*32+55)+'Z',i%2?'#e5a9c22a':'#8ebbe22c'))+N(11,i=>E((i*19)%160,13+i%2*8,3,3,['#f9d6a2','#cbb7ef','#b4daeb'][i%3],.85))+P('M0 117 Q80 100 160 117 V160 H0Z','#40384f')+portraitOf(81,20,1.11,'singing','#ad8bbb')+
        P('M101 105 Q108 91 113 81 L124 87 Q124 108 111 118Z',person.skin,person.shade,1)+G(116,76,.8,R(-3,-13,6,30,'#424952',2)+E(0,-13,5,7,'#69717c')+P('M-3 -15 H3 M-3 -12 H3','none','#c1c1c8',.7),23)+N(7,i=>E(12+i*24,151+i%2*4,13,12,'#272c3f'))+N(6,i=>P('M'+(13+i*26)+' 146 l-3 -16','none',['#f0bfd2','#a7d6e2','#f0dbab'][i%3],2.8));break;
    case 'recording':
      a=R(0,0,160,160,url('stage'))+N(8,i=>R(i*21,0,16,88,i%2?'#807285':'#655b70',2))+window(9,12,76,57)+portraitOf(108,24,.93,'calm','#b09cba')+P('M0 109 Q80 99 160 109 V160 H0Z','#535d69')+N(12,i=>R(7+i*12,116,4,32,'#9da1a7',1)+R(5+i*12,120+(i*7)%23,8,4,palette[i%8],1))+P('M72 60 V112','none','#b5bbc0',3)+E(72,57,8,13,'#b3bcc6')+E(72,57,5,10,'#5f6876');break;
    case 'film':
      a=room()+P('M0 18 Q81 -3 160 13 V86 Q80 67 0 87Z','#a8beb2')+E(30,36,18,20,'#e5d9c3')+P('M4 72 L41 23 L70 74Z','#93afa7')+portrait(companion,116,38,.75,'smile','#869aab')+portraitOf(61,23,1.05,'smile','#b8798b')+G(105,126,.92,R(-34,-16,68,35,'#3f4756',3)+P('M-34 -24 H34 V-16 H-34Z','#ece3d4')+N(6,i=>P('M'+(-33+i*12)+' -24 h6 l6 8 h-6Z','#47505c'))+N(3,i=>R(-25,-8+i*7,50-i*5,1.6,'#e9dfd1')),-8);break;
    case 'portrait':
      a=R(0,0,160,160,url('wall'))+window(0,8,52,102)+E(127,42,50,38,'#d2c3b0',.7)+N(6,i=>E(123+i%2*17,24+i*17,13,19,'#a3bd9f',.6))+portraitOf(85,13,1.25,'smile','#b46a82')+P('M111 137 Q129 121 139 134 L149 160 H100Z','#e5d6c8');break;
  }
  // Soft light and tiny paper-like texture, not blocky pixel rendering.
  const texture=N(19,i=>E((i*37+pick(31))%160,(i*43+pick(19,5))%160,.55,.55,i%2?'#fff8e8':'#695d66',.19));
  return defs+a+texture+R(0,0,160,160,url('skinlight'));
}
