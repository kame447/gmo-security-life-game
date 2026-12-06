import type { TopicId } from '../phone/installed-apps';
import { accountIdentity, identityHash, picdaysScene, publicAccount } from '../phone/picdays-catalog';

const r=(x:number,y:number,w:number,h:number,c:string)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
const e=(x:number,y:number,rx:number,ry:number,c:string)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/>`;
const p=(points:string,c:string)=>`<polygon points="${points}" fill="${c}"/>`;
const line=(x1:number,y1:number,x2:number,y2:number,c:string,w=2)=>`<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${c}" stroke-width="${w}" fill="none"/>`;
const repeat=(n:number,draw:(i:number)=>string)=>Array.from({length:n},(_,i)=>draw(i)).join('');
const colors=['#bc705a','#598c8e','#c39b49','#796c9b','#6385a7','#88a568'];
const wrap=(content:string,size=160)=>`<svg viewBox="0 0 ${size} ${size}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">${content}</svg>`;

export function accountAvatarSvg(author:string,authorId?:string):string {
  const key=accountIdentity(author,authorId),hash=identityHash(key),account=publicAccount(author);
  const background=account?.color??(key==='haru'?'#78a678':key==='aoi'?'#829cc6':colors[hash%colors.length]);
  const icon=account?.icon??'person';
  let foreground='';
  if(icon==='music')foreground=r(13,5,5,12,'#fff4dd')+r(17,5,5,4,'#fff4dd')+e(11,18,5,3,'#fff4dd')+e(20,20,4,3,'#fff4dd');
  else if(icon==='sport')foreground=e(16,16,11,11,'#fffaf0')+p('16,8 22,12 20,19 12,19 10,12','#294344')+p('6,12 10,12 12,6 8,8','#294344')+p('25,15 27,20 21,25 20,19','#294344')+p('11,26 7,23 12,19 15,24','#294344');
  else if(icon==='food')foreground=e(16,17,12,10,'#fff3df')+e(16,17,8,6,'#d59955')+repeat(4,i=>e(11+i*3,14+i%2*4,2,2,'#a54d45'));
  else if(icon==='camera')foreground=r(5,9,22,15,'#f3ecdc')+r(9,6,8,5,'#f3ecdc')+e(16,16,7,7,'#273e51')+e(16,16,4,4,'#82b6c7')+r(22,11,3,2,'#b58a50');
  else if(icon==='news')foreground=r(7,6,18,21,'#eff3f4')+r(10,9,12,5,'#405d89')+repeat(4,i=>r(10,16+i*2,12,1,'#8593a5'));
  else if(icon==='train')foreground=r(6,6,20,20,'#f4e8d0')+r(9,9,14,8,'#446f82')+r(6,19,20,3,'#466d5f')+r(9,23,4,2,'#30363e')+r(19,23,4,2,'#30363e');
  else if(icon==='book')foreground=r(6,6,20,21,'#fff1d7')+r(15,6,2,21,'#9a7856')+repeat(5,i=>r(8,10+i*3,5,1,'#bba98c')+r(19,10+i*3,5,1,'#bba98c'));
  else {
    const skin=['#e3b891','#edc9a8','#c88d69'][hash%3],hair=key==='haru'?'#523c35':key==='aoi'?'#493e50':['#3c3537','#785542','#584259','#343e48'][hash%4];
    const shirt=key==='haru'?'#315e72':key==='aoi'?'#a36070':colors[(hash>>>7)%colors.length];
    foreground=p('2,32 4,24 10,20 22,20 29,24 32,32',shirt)+r(7,6,18,17,hair)+r(10,10,12,13,skin)+r(8,11,3,7,skin)+r(21,11,3,7,skin)+r(8,7,15,5,hair)+r(10,13,2,2,'#463a35')+r(20,13,2,2,'#463a35')+r(14,19,4,1,'#9b6255')+r(13,23,6,4,skin);
    if(key==='aoi'||hash%3===0)foreground+=r(6,10,3,14,hair)+r(24,10,3,14,hair);
  }
  return wrap(r(0,0,32,32,background)+e(16,12,13,10,'#ffffff15')+foreground,32);
}

export function renderAccountAvatar(author:string,authorId?:string,className='social-avatar'):HTMLElement {
  const node=document.createElement('span');
  node.className=className+' picdays-avatar';
  node.dataset.accountAvatar=accountIdentity(author,authorId);
  node.setAttribute('aria-label',author+'のアイコン');node.setAttribute('role','img');
  node.innerHTML=accountAvatarSvg(author,authorId);
  return node;
}

/** Square, framed pixel-art compositions; deterministic across feed, story and profile. */
export function picdaysPhotoSvg(topic:TopicId,seed=0,caption=''):string {
  const scene=picdaysScene(topic,seed,caption);
  const accent=colors[seed%colors.length],shift=(seed%9)-4;
  const sky=(sunset=false)=>r(0,0,160,160,sunset?'#efb383':'#a6c8df')+r(0,29,160,17,sunset?'#e7a1a7':'#bad7e7')+r(0,74,160,37,sunset?'#f4d6a4':'#d5e2df')+e(124-shift,39,13,13,sunset?'#fbe1a5':'#f6edc8')+repeat(3,i=>e(22+i*47+shift,25+i%2*14,19,5,sunset?'#f1c1af':'#f0eee3')+e(16+i*47+shift,22+i%2*14,12,6,sunset?'#f1c1af':'#f7f5ec'));
  const tree=(x:number,y:number,scale=1)=>`<g transform="translate(${x} ${y}) scale(${scale})">${r(12,35,8,45,'#79583e')+r(15,37,2,38,'#aa825b')+e(16,34,25,28,'#3c765a')+e(6,22,18,19,'#659769')+e(25,24,17,19,'#538762')+e(14,12,12,12,'#87ad73')+e(10,30,6,5,'#9fb67c')}</g>`;
  const grass=()=>r(0,87,160,73,'#719a6b')+p('0,101 160,90 160,160 0,160','#87ac72')+repeat(45,i=>r((i*37+seed*3)%158,100+(i*17)%58,2,2,i%3?'#66945f':'#b0c485'));
  const flower=(x:number,y:number,c:string,scale=1)=>`<g transform="translate(${x} ${y}) scale(${scale})">${line(0,20,0,2,'#426a4a',2)+p('-1,12 -10,7 -3,15','#54875a')+p('1,14 10,9 2,18','#54875a')+e(0,-4,4,6,c)+e(-5,0,5,4,c)+e(5,0,5,4,c)+e(0,4,4,5,c)+e(0,0,3,3,'#e9bf62')}</g>`;
  const garden=()=>repeat(18,i=>flower((i*27+12)%160,105+(i*13)%39,['#e9bb72','#efc1cc','#ece4d4','#b284bf'][i%4],.65+(i%3)*.2));
  const desk=()=>r(0,0,160,160,'#b68a65')+repeat(9,i=>r(0,i*19+5,160,1,'#a37959'))+p('0,10 160,0 160,25 0,49','#e1b990')+e(80,131,68,14,'#795d4b');
  const book=(x:number,y:number,w:number,h:number,c:string)=>r(x+3,y+3,w,h,'#725e54')+r(x,y,w,h,c)+r(x+3,y+3,w-6,h-6,'#f5e8cd')+r(x+2,y+1,4,h-2,c)+repeat(5,i=>r(x+10,y+12+i*5,w-16,1,'#a89d91'));
  const cup=(x:number,y:number)=>e(x,y+26,35,11,'#876b59')+e(x,y,37,31,'#f0e6d4')+e(x+29,y,16,13,'#f0e6d4')+e(x+29,y,9,7,'#b58a6b')+e(x,y,28,24,'#a16b47')+e(x-5,y-4,17,13,'#dba97b')+e(x-10,y-7,7,6,'#f1d6a5')+e(x+2,y-7,7,6,'#f1d6a5')+p(`${x-16},${y-4} ${x+10},${y-4} ${x-3},${y+13}`,'#f1d6a5');
  const plate=(x=80,y=84)=>e(x,y+6,66,48,'#8a6f5e')+e(x,y,65,49,'#f4eee0')+e(x,y,55,39,'#e1d9c4')+e(x,y,51,35,'#f9f3e2');
  const windows=(x:number,y:number,w:number,h:number)=>r(x,y,w,h,'#416776')+r(x+2,y+2,w-4,h-4,'#85adbd')+line(x,y+h/2,x+w,y+h/2,'#c6d8d8',2)+line(x+w/2,y,x+w/2,y+h,'#c6d8d8',2);
  const person=(x:number,y:number,c:string)=>e(x,y+23,12,4,'#354c5260')+r(x-6,y+9,12,16,c)+r(x-5,y+25,4,13,'#3c4655')+r(x+1,y+25,4,13,'#3c4655')+e(x,y,7,8,'#d6a581')+r(x-7,y-8,14,5,'#403837');
  let a='';
  switch(scene){
    case 'park-bench':case 'park-play':case 'park-path':
      a=sky()+grass()+tree(13,36,1.15)+tree(124,43,.85)+tree(98,57,.6)+p('68,87 89,87 150,160 23,160','#dbc6a6')+line(69,88,23,160,'#b49d84',2);
      if(scene==='park-bench')a+=e(50,129,34,7,'#4a7058')+r(24,99,54,8,'#805b40')+r(24,96,54,4,'#bc8b5d')+r(24,111,54,9,'#b2865c')+r(27,117,4,16,'#4b4c45')+r(70,117,4,16,'#4b4c45')+r(31,87,4,14,'#4b4c45')+r(67,87,4,14,'#4b4c45')+r(31,87,40,12,'#a67d52');
      if(scene==='park-play')a+=line(39,136,63,55,'#a2694c',5)+line(117,136,95,55,'#a2694c',5)+r(60,53,37,5,'#a2694c')+line(72,58,72,108,'#62757a',2)+line(87,58,87,108,'#62757a',2)+r(67,108,25,6,'#ddaa5c')+person(106,105,accent);
      if(scene==='park-path')a+=person(82+shift,96,accent)+repeat(4,i=>e(14+i*35,147-i%2*8,7,3,'#e9c9a5'));
      break;
    case 'garden':case 'flower-close':case 'bouquet':
      if(scene==='garden')a=sky()+grass()+tree(19,42,.7)+tree(124,36,.9)+p('0,127 160,103 160,160 0,160','#936d51')+garden()+repeat(7,i=>r(i*26,153,20,5,'#d7c3a0'));
      else if(scene==='flower-close')a=r(0,0,160,160,'#597d64')+repeat(12,i=>e((i*43)%160,(i*31)%160,20,13,i%2?'#87aa77':'#416952'))+flower(79+shift,79,'#f1d4d7',3.4)+flower(121,112,'#e5b1c3',1.4)+flower(25,137,'#e7d3a2',1.7);
      else a=desk()+p('27,60 132,60 110,150 57,150','#e9d9c3')+repeat(9,i=>flower(38+i*10,34+i%3*12,['#e9c8d5','#e8b96b','#f1e8d2'][i%3],1.4))+r(53,118,62,8,accent);
      break;
    case 'street':case 'storefront':case 'night-street':case 'news':{
      const night=scene==='night-street';a=night?r(0,0,160,160,'#374b70')+e(126,21,9,9,'#f0e4c1'):sky();
      a+=p('0,97 160,97 160,160 0,160','#69747a')+p('0,110 160,110 160,123 0,123','#c8bdae')+repeat(3,i=>{
        const x=i*53,y=scene==='storefront'?32:47+i%2*14;
        return r(x,y,52,100-y,['#d9ba9a','#c5b8ac','#e6cfaa'][i])+r(x,y,52,6,'#8a6f61')+windows(x+8,y+13,15,18)+windows(x+29,y+13,15,18)+r(x+4,y+43,44,15,[accent,'#b47767','#7b9274'][i])+r(x+6,y+60,17,99-y-60>0?99-y-60:12,'#6a6557')+windows(x+27,y+60,19,12);
      })+repeat(5,i=>r(i*34,136,15,2,'#d8d4b8'));
      if(scene==='storefront')a+=r(48,68,64,8,'#f3dec2')+repeat(8,i=>r(48+i*8,76,7,10,i%2?'#eddac2':accent))+windows(61,91,22,17)+r(87,91,16,21,'#6c5750')+r(96,101,3,2,'#e2c88b');
      if(scene==='news')a+=p('17,120 143,120 124,160 36,160','#a7a5a1')+r(44,119,72,23,'#bca58a')+r(48,119,64,16,'#658d5d')+repeat(9,i=>flower(53+i*6,120,['#e4b2c2','#efc875','#f3eadb'][i%3],.6));
      a+=person(30+shift,113,accent)+person(119,126,'#6b7f9d');break;
    }
    case 'notebook':case 'desk':case 'book-close':case 'bookshelf':{
      if(scene==='bookshelf')a=r(0,0,160,160,'#875e46')+repeat(3,j=>r(7,9+j*51,146,44,'#5b493c')+repeat(11,i=>r(11+i*13,15+j*51+(i%3)*4,10,35-(i%3)*4,colors[(i+j+seed)%6])+r(13+i*13,22+j*51,6,2,'#ddc7a2'))+r(5,51+j*51,150,5,'#c39870'));
      else {
        a=desk()+book(17+shift,21,scene==='book-close'?108:91,111,scene==='book-close'?'#677d9c':accent);
        if(scene!=='book-close')a+=r(61+shift,23,2,105,'#b8a68c')+repeat(7,i=>r(66+shift,37+i*10,34,1,'#a6a9a4'))+r(125,27,8,90,'#536d88')+p('125,117 133,117 129,128','#d3bd96')+r(125,26,8,7,'#dbc67e');
        if(scene==='desk')a+=r(108,91,44,33,'#d0a45f')+r(114,97,32,20,'#f1d9b0')+e(131,46,18,18,'#f0e6d2')+e(131,46,13,13,'#8c5e43');
        if(scene==='book-close')a+=r(22,27,98,14,accent)+r(35,31,67,3,'#f7edcf')+r(53,84,35,28,'#a9c6a2')+p('53,112 73,87 88,112','#607e68');
      }break;
    }
    case 'bento':case 'pasta':case 'cooking':
      a=desk();
      if(scene==='bento'){
        a+=r(16,25,128,114,'#5e4740')+r(20,29,120,106,'#a37155')+r(25,34,110,96,'#3f4542')+r(29,39,55,87,'#e8dec2')+repeat(28,i=>e(34+(i*11)%45,44+(i*13)%77,2,1,'#fff3d6'))+e(56,76,12,10,'#a94e48')+r(90,38,40,41,'#759b65')+repeat(6,i=>e(96+(i%3)*10,48+Math.floor(i/3)*16,6,7,i%2?'#a65841':'#d2ac65'))+r(90,86,40,40,'#d2ad61')+repeat(3,i=>r(96,91+i*11,28,7,'#f0d58d'));
      }else {
        a+=plate();
        if(scene==='pasta')a+=repeat(29,i=>e(48+(i*13)%63,59+(i*11)%51,9,3,i%3?'#d7a44f':'#edc972'))+repeat(8,i=>e(48+(i*17)%61,58+(i*13)%50,5,4,'#bb5846'))+repeat(6,i=>p(`${51+i*10},70 ${57+i*10},64 ${63+i*10},70 ${57+i*10},75`,'#577c4b'));
        else a+=r(37,56,40,38,'#c58349')+repeat(4,i=>r(40,60+i*8,34,3,'#8e593a'))+r(83,55,29,43,'#78a263')+repeat(7,i=>e(84+(i*7)%27,62+i*5,6,5,'#4f8256'))+e(76,105,24,11,'#e8cf86');
      }
      a+=r(16,10,3,120,'#5c4d46')+r(22,10,3,120,'#5c4d46');break;
    case 'coffee':case 'cake':case 'cafe-window':
      if(scene==='cafe-window')a=r(0,0,160,160,'#c8b19a')+windows(5,6,150,82)+r(0,89,160,71,'#ba987a')+r(0,93,160,6,'#8e7058')+book(93,108,48,41,accent)+cup(51,116);
      else if(scene==='coffee')a=desk()+cup(75,78)+r(118,51,17,67,'#c0c5c4')+e(126,48,9,13,'#d9d9d0')+p('5,128 59,118 67,155 9,158','#eee0cd');
      else a=desk()+plate()+p('35,72 91,49 121,70 65,94','#f8ebd7')+p('35,72 65,94 65,116 35,94','#c99d70')+p('65,94 121,70 121,91 65,116','#d6af85')+p('35,83 65,104 121,80 121,85 65,110 35,89','#f1e8d5')+e(79,70,10,8,'#c65458')+p('73,63 79,57 86,63','#5d8f62')+repeat(5,i=>r(76+i*2,67+i%2*4,1,1,'#f5d495'));
      break;
    case 'clouds':case 'sunset':case 'blue-sky':
      a=sky(scene==='sunset')+p('0,135 24,112 48,128 77,104 100,121 128,107 160,131 160,160 0,160',scene==='sunset'?'#776779':'#74948b')+p('0,150 38,130 80,144 122,126 160,145 160,160 0,160',scene==='sunset'?'#53546a':'#50786f');
      if(scene==='clouds')a+=e(56,49,39,17,'#eff2ec')+e(39,37,25,16,'#f8f5ec')+e(79,40,24,20,'#f3f4ec')+e(105,80,31,11,'#edf1ec');
      break;
    case 'train-platform':case 'train-window':case 'train-exterior':
      if(scene==='train-window')a=r(0,0,160,160,'#b3aea4')+r(9,9,142,111,'#475c68')+sky()+p('0,99 160,81 160,120 0,120','#83a571')+tree(34,58,.65)+tree(107,53,.65)+r(0,119,160,41,'#b5ada0')+r(0,0,160,9,'#666d6f')+r(0,0,9,124,'#666d6f')+r(151,0,9,124,'#666d6f')+r(0,120,160,7,'#666d6f')+r(18,144,125,16,'#597189');
      else {
        a=sky()+r(0,87,160,73,'#828b88')+p('0,145 160,111 160,118 0,157','#434951')+line(0,139,160,105,'#c7c1b8',4)+line(0,155,160,122,'#c7c1b8',4)+repeat(8,i=>r(i*24,127-i*3,6,13,'#5a5c5a'))+p('0,99 160,76 160,115 0,144','#b2aaa0')+line(0,139,160,110,'#e4c75f',5);
        a+=r(8,44,144,61,'#e3e8df')+r(8,84,144,8,accent)+repeat(6,i=>windows(15+i*22,52,15,24))+r(8,97,144,8,'#677177')+e(30,107,8,7,'#40454b')+e(132,107,8,7,'#40454b');
        if(scene==='train-platform')a+=r(0,23,160,10,'#586e73')+r(18,32,4,99,'#788685')+r(139,32,4,82,'#788685')+person(103,126,'#687d9d');
      }break;
    case 'football':case 'running':case 'gym':
      if(scene==='football')a=sky()+r(0,73,160,87,'#6d9b65')+repeat(6,i=>r(0,80+i*14,160,7,'#80a76e'))+p('0,53 160,53 160,77 0,77','#566b81')+repeat(26,i=>r((i*31)%160,58+i%4*4,3,3,colors[i%6]))+line(0,114,160,114,'#e8e7cb')+e(80,114,25,13,'#e8e7cb')+e(80,114,23,11,'#7c9e67')+person(60,101,accent)+person(102,85,'#e8d8b2')+e(84,136,8,7,'#e9e6d3')+p('84,130 89,134 87,139 80,139 79,134','#424d50');
      else if(scene==='running')a=sky()+p('0,76 160,76 160,160 0,160','#b87761')+repeat(5,i=>line(i*40-25,76,i*49-20,160,'#e9d4bf',2))+p('19,110 51,94 83,121 72,137 26,133','#e6e6dd')+p('83,121 72,137 26,133 20,141 75,146 91,131','#66757f')+p('79,89 108,80 145,113 139,128 94,124','#d7dfda')+p('94,124 139,128 148,118 151,130 140,138 92,135','#677986');
      else a=r(0,0,160,160,'#a8b2b7')+r(0,89,160,71,'#b1a38e')+windows(12,10,66,69)+r(88,18,58,12,'#677b83')+repeat(4,i=>r(92+i*13,33,9,42,'#53636a'))+e(47,123,29,8,'#766d64')+r(19,114,57,13,'#515b65')+r(23,105,9,31,'#37434e')+r(63,105,9,31,'#37434e')+r(112,91,19,53,'#759cb5')+r(115,85,13,8,'#d7e3de');
      break;
    case 'dog':case 'cat':case 'pet-toy':{
      const cat=scene==='cat';
      a=r(0,0,160,160,'#ddd0b8')+r(0,77,160,83,'#ae9780')+repeat(8,i=>r(0,81+i*10,160,1,'#9f886f'))+e(79,125,66,26,accent)+e(80,116,50,20,'#f0e5cc');
      const fur=cat?'#a5a5a0':'#cfad83',dark=cat?'#646d71':'#886747';
      a+=e(81,111,32,29,fur)+e(80,68,37,38,fur)+e(80,71,29,27,cat?'#d4d3c8':'#e3c49c');
      if(cat)a+=p('45,54 44,16 68,37',dark)+p('92,37 118,16 116,57',dark)+p('49,46 50,27 62,38','#c69293')+p('99,38 112,27 112,46','#c69293');
      else a+=e(42,64,13,28,dark)+e(118,64,13,28,dark)+e(80,86,18,16,'#ead5b1');
      a+=e(66,65,4,5,'#373a3a')+e(94,65,4,5,'#373a3a')+e(67,63,1,1,'#ffffff')+e(95,63,1,1,'#ffffff')+e(80,83,6,4,'#4a4141')+line(80,88,80,92,'#756457')+line(80,92,73,96,'#756457')+line(80,92,87,96,'#756457')+e(64,134,14,7,fur)+e(96,134,14,7,fur);
      if(scene==='pet-toy')a+=e(128,133,13,13,'#bc6c5c')+e(124,129,5,4,'#df9d75');break;
    }
    case 'beach':case 'sea-sunset':case 'shells':
      a=sky(scene==='sea-sunset')+r(0,84,160,76,scene==='sea-sunset'?'#8a92a0':'#649cb3')+repeat(12,i=>r((i*43+seed)%143,91+(i*11)%43,12+i%3*7,2,scene==='sea-sunset'?'#e4baaa':'#b4d4d8'))+p('0,134 40,122 74,139 110,127 160,140 160,160 0,160','#e1c19c')+line(0,134,160,141,'#e8e4cf',3);
      if(scene==='sea-sunset')a+=repeat(5,i=>r(118-i*5,85+i*9,19+i*7,2,'#f2d2a1'));
      if(scene==='shells')a+=p('0,99 160,112 160,160 0,160','#dcc0a0')+repeat(6,i=>e(27+i*21,122+i%3*10,8,6,'#f1e4d2')+repeat(3,j=>line(27+i*21,123+i%3*10,20+i*21+j*6,119+i%3*10,'#b99c86',1)));
      break;
    case 'concert':
      a=r(0,0,160,160,'#242840')+p('12,5 43,5 92,121 41,121','#624c89')+p('113,5 145,5 130,122 64,122','#825e87')+r(0,103,160,11,'#514558')+repeat(7,i=>r(i*24,13,18,5,['#d2b5e0','#efd29c','#85b7d2'][i%3]))+r(31,37,98,54,'#372f51')+repeat(9,i=>r(35+i*10,45+(i%3)*10,5,24,'#665c9b'))+person(80,75,'#efcad5')+line(85,78,98,114,'#c7c0c5',2)+repeat(17,i=>e((i*21)%160,136+i%3*9,8,9,'#292a3b')+r((i*21+4)%160,119+i%4*5,2,12,['#b9d9ee','#e5afd0','#e8c999'][i%3]));break;
    case 'recording':
      a=r(0,0,160,160,'#564d60')+repeat(7,i=>r(i*24,0,20,81,i%2?'#6b6072':'#494351'))+windows(22,18,105,54)+r(0,96,160,64,'#9b826c')+r(15,109,132,39,'#3d4653')+repeat(12,i=>r(21+i*10,115,4,24,'#7f858e')+r(18+i*10,120+(i*7)%17,9,5,colors[i%6]))+r(81,36,6,48,'#b5b6b0')+e(84,34,11,17,'#8d979e')+e(84,34,7,13,'#434954')+r(66,47,36,3,'#acb0af');break;
    case 'film':
      a=r(0,0,160,160,'#6a716c')+r(0,99,160,61,'#9f8c75')+r(16,15,128,84,'#c9b29b')+p('12,94 65,25 144,94','#a6b0a0')+person(61,81,'#a86a6a')+person(101,89,'#6f8da5')+r(21,108,94,38,'#272e37')+r(21,101,94,8,'#eee7d7')+repeat(7,i=>p(`${21+i*14},101 ${29+i*14},101 ${35+i*14},109 ${27+i*14},109`,'#313741'))+repeat(4,i=>r(32,116+i*6,72-i*8,2,'#dad5c4'));break;
    case 'portrait':
      a=r(0,0,160,160,'#d5c5ba')+windows(12,8,55,110)+r(99,0,61,160,'#aeb6ad')+e(99,155,64,43,'#9d6078')+e(96,58,37,44,'#5b454a')+e(96,63,27,35,'#e6bc9f')+r(69,27,49,16,'#5b454a')+r(67,37,8,56,'#5b454a')+r(118,38,9,57,'#5b454a')+e(86,61,3,3,'#3f3e44')+e(106,61,3,3,'#3f3e44')+e(96,79,7,2,'#aa6e70')+r(86,93,19,21,'#e6bc9f')+p('63,116 86,109 96,121 105,109 130,117 151,160 43,160','#a9687e')+p('86,109 96,121 105,109 99,134 92,134','#e9dfd3');break;
  }
  // Light grain is sparse and deterministic, not random UI repainting.
  a+=repeat(25,i=>r((i*47+seed*17)%158,(i*29+seed*7)%158,1,1,i%2?'#ffffff22':'#18222b18'));
  return wrap(a);
}

export function renderPicdaysPhoto(topic:TopicId,seed=0,caption='',title:string=topic):HTMLElement {
  const art=document.createElement('div');
  art.className='social-photo photo-'+topic; art.dataset.photoScene=picdaysScene(topic,seed,caption);
  art.setAttribute('role','img');art.setAttribute('aria-label',caption||title);
  art.innerHTML=picdaysPhotoSvg(topic,seed,caption);
  return art;
}
