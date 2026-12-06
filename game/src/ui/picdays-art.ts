import type { TopicId } from '../phone/installed-apps';
import { accountIdentity, identityHash, picdaysScene, publicAccount } from '../phone/picdays-catalog';
import { illustratedScene } from './picdays-illustration';
import { personDesign, portrait } from './picdays-portrait';

const r=(x:number,y:number,w:number,h:number,c:string)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
const e=(x:number,y:number,rx:number,ry:number,c:string)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/>`;
const repeat=(n:number,draw:(i:number)=>string)=>Array.from({length:n},(_,i)=>draw(i)).join('');
const colors=['#bc705a','#598c8e','#c39b49','#796c9b','#6385a7','#88a568'];
const wrap=(content:string,size=160)=>`<svg viewBox="0 0 ${size} ${size}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" shape-rendering="geometricPrecision" xmlns="http://www.w3.org/2000/svg">${content}</svg>`;

export function accountAvatarSvg(author:string,authorId?:string):string {
  const key=accountIdentity(author,authorId),hash=identityHash(key),account=publicAccount(author);
  const background=account?.color??(key==='haru'?'#78a678':key==='aoi'?'#829cc6':colors[hash%colors.length]);
  const icon=account?.icon??'person';
  let foreground='';
  if(icon==='music'||icon==='sport'||icon==='person'){
    return wrap(r(0,0,100,100,background)+e(50,38,41,38,'#ffffff25')+portrait(personDesign(key),50,6,.98,'smile'),100);
  }
  if(icon==='food')foreground=e(16,17,12,10,'#fff3df')+e(16,17,8,6,'#d59955')+repeat(4,i=>e(11+i*3,14+i%2*4,2,2,'#a54d45'));
  else if(icon==='camera')foreground=r(5,9,22,15,'#f3ecdc')+r(9,6,8,5,'#f3ecdc')+e(16,16,7,7,'#273e51')+e(16,16,4,4,'#82b6c7')+r(22,11,3,2,'#b58a50');
  else if(icon==='news')foreground=r(7,6,18,21,'#eff3f4')+r(10,9,12,5,'#405d89')+repeat(4,i=>r(10,16+i*2,12,1,'#8593a5'));
  else if(icon==='train')foreground=r(6,6,20,20,'#f4e8d0')+r(9,9,14,8,'#446f82')+r(6,19,20,3,'#466d5f')+r(9,23,4,2,'#30363e')+r(19,23,4,2,'#30363e');
  else if(icon==='book')foreground=r(6,6,20,21,'#fff1d7')+r(15,6,2,21,'#9a7856')+repeat(5,i=>r(8,10+i*3,5,1,'#bba98c')+r(19,10+i*3,5,1,'#bba98c'));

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

/** Original vector illustrations with scene-appropriate composition and stable character identity. */
export function picdaysPhotoSvg(topic:TopicId,seed=0,caption='',author='自分',authorId?:string):string {
  return wrap(illustratedScene(picdaysScene(topic,seed,caption),seed,caption,accountIdentity(author,authorId)));
}

export function renderPicdaysPhoto(topic:TopicId,seed=0,caption='',title:string=topic,author='自分',authorId?:string):HTMLElement {
  const art=document.createElement('div');
  art.className='social-photo photo-'+topic; art.dataset.photoScene=picdaysScene(topic,seed,caption);
  art.setAttribute('role','img');art.setAttribute('aria-label',caption||title);
  art.innerHTML=picdaysPhotoSvg(topic,seed,caption,author,authorId);
  return art;
}
