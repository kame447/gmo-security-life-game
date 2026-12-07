import type { ObjectDef } from '../../core/types';
import { CREAM, GOODS, INK, WOOD, book, cup, furniturePart, monitor, shelf, table, type FurnitureArtPart, type FurniturePainter } from './isometric-common';
import { facilityFurniture } from './isometric-facilities';

function food(p:FurniturePainter,x:number,y:number,z:number,kind='bread',n=0):void{
  if(kind==='fruit'||kind==='greens'){
    const color=kind==='greens'?'#79a25b':n%3===0?'#d89e57':n%3===1?'#bf6c4e':'#d4b663';
    p.roundedBox(x,y,4,4,z,2,color,1.5);
    p.roundedBox(x+.5,y+.5,3,3,z+2,1,kind==='greens'?'#91b365':color,1);
    p.dot([x+1,y+1,z+3],kind==='greens'?'#b1c77d':'#e5bc80');
    p.line([x+2,y+2,z+3],[x+2,y+2,z+4],'#6e8750');
  }else if(kind==='cake'){
    p.box(x,y,5,5,z,2,'#bd8456');p.box(x,y,5,5,z+2,2,'#eee1bd');p.box(x+2,y+2,2,2,z+4,1,'#c66c5a');
  }else{
    p.box(x,y,kind==='baguette'?8:5,4,z,2,'#bf8750');p.box(x+1,y,kind==='baguette'?6:3,4,z+2,1,'#e1b16b');
    p.line([x+2,y+1,z+3],[x+3,y+3,z+3],'#f0cc87');
  }
}

function produce(p:FurniturePainter,style?:string,fruit=false):void{
  table(p,9,'#b58c5c');
  const crates:{x:number;y:number;n:number;depth:number}[]=[];
  for(let y=2;y<p.d-4;y+=9)for(let x=2,n=0;x<p.w-4;x+=9,n++){
    const world=p.transform([x,y,0]);crates.push({x,y,n,depth:world[0]+world[1]});
  }
  for(const {x,y,n} of crates.sort((a,b)=>a.depth-b.depth)){
    const w=Math.min(8,p.w-x-2),d=Math.min(8,p.d-y-2);
    p.box(x,y,w,d,9,2,'#a37b50');p.top(x+1,y+1,w-2,d-2,11.1,'#d0b378');
    food(p,x+1,y+1,11,style==='greens'?'greens':fruit?'fruit':'greens',n);
    if(w>6&&d>6)food(p,x+3,y+3,11,fruit?'fruit':style==='roots'?'fruit':'greens',n+1);
  }
  p.front(3,p.d-1,7,Math.min(9,p.w-6),2,CREAM);
}

function cooler(p:FurniturePainter,freezer=false):void{
  const height=freezer?12:29;
  p.box(1,1,p.w-2,p.d-2,0,height,'#d7e2d8');
  if(freezer){
    p.top(3,3,p.w-6,p.d-6,height+.1,'#91b8bd',INK);p.line([p.w/2,3,height+1],[p.w/2,p.d-3,height+1],'#e2e7d8');
    for(let x=5;x<p.w-4;x+=6)p.top(x,5,3,4,height+.2,GOODS[Math.floor(x/6)%5]);
  }else{
    p.front(3,p.d-1,4,p.w-6,21,'#739aa3',INK);
    for(let x=5,n=0;x<p.w-5;x+=5,n++)for(const z of [6,13,20]){
      p.front(x,p.d-1,z,3,4,GOODS[(n+z)%5]);p.front(x,p.d-1,z+2,3,1,CREAM);
    }
    for(let x=2;x<p.w-3;x+=16){p.front(x,p.d-1,3,1,23,'#e6ebda');p.front(x+12,p.d-1,11,1,6,'#dbe5d5');}
    p.front(3,p.d-1,26,p.w-6,2,'#8ab7a6');
  }
}

function counter(p:FurniturePainter,kind:string,side=false):void{
  const color=kind.startsWith('pharmacy')?'#9cbdae':kind.startsWith('konbini')?'#9bb2a0':kind.startsWith('bookstore')?'#9f8664':'#b8946b';
  p.box(1,1,p.w-2,p.d-2,0,13,color);p.box(0,0,p.w,p.d,13,2,'#e2d9b7');
  p.front(3,p.d-1,3,p.w-6,7,color);p.front(3,p.d-1,11,p.w-6,1,'#d4c6a5');
  if(!side){
    monitor(p,Math.max(3,p.w-19),3,15,Math.min(12,p.w-6));p.top(Math.max(3,p.w-19),p.d-5,10,3,15.2,'#697a73');
    p.box(4,4,6,6,15,2,'#c2b079');p.top(5,5,4,4,17.1,'#e8d9b0');
  }
}

function displayCase(p:FurniturePainter,bread=false):void{
  p.box(1,1,p.w-2,p.d-2,0,7,'#b99870');
  p.box(2,2,p.w-4,p.d-4,7,2,'#e2d8b9');
  for(let x=4;x<p.w-5;x+=8)food(p,x,Math.max(3,p.d/2-2),9,bread?'bread':'cake');
  for(const x of [2,p.w-3]){
    p.face([[x,2,9],[x,p.d-2,9],[x,p.d-2,19],[x,2,19]],'#a9cbc750');
    for(const y of [2,p.d-3])p.box(x,y,1,1,8,11,'#8eaaa5');
    p.line([x,2,19],[x,p.d-2,19],'#b4c7bb');
  }
  p.front(3,p.d-2,9,p.w-6,10,'#b6d4cf70');p.top(2,2,p.w-4,p.d-4,19,'#c4ded090',INK);
  p.line([4,3,19],[p.w-4,3,19],'#ecedd9');
}

export function shopFurniture(o:ObjectDef,kind:string):FurnitureArtPart[]|undefined{
  const fixture=facilityFurniture(o,kind);if(fixture)return fixture;
  if(kind==='shop-floor')return[furniturePart(o,p=>{
    const color=o.style==='dark-wood'?'#9e7959':o.style==='doma'?'#b8ab90':o.style==='tile-mint'?'#c5d6bd':'#dddccc';
    p.top(0,0,p.w,p.d,0,color);
    const step=o.style==='dark-wood'?8:16;
    for(let y=0;y<p.d;y+=step)p.line([0,y,.1],[p.w,y,.1],o.style==='dark-wood'?'#886749':'#b4bbaa');
    for(let x=0;x<p.w;x+=16)p.line([x,0,.1],[x,p.d,.1],o.style==='dark-wood'?'#a68861':'#b4bbaa');
  },{height:2,decal:true})];
  if(kind.endsWith('-counter')||kind==='counter')return[furniturePart(o,p=>counter(p,kind,o.style==='side'),{height:31})];
  if(kind==='counter-side-panel'||kind==='ticket-window-side')return[furniturePart(o,p=>{
    p.box(3,1,p.w-6,p.d-2,0,15,'#ac9372');p.box(2,0,p.w-4,p.d,15,2,'#d8c7a3');
  },{height:20})];
  if(kind==='cafe-table')return[furniturePart(o,p=>{
    table(p,11,'#bf9568');p.top(4,4,Math.max(6,p.w-8),Math.max(5,p.d-8),11.1,'#d7bf93');
    cup(p,4,4,12);if(p.w>16)cup(p,p.w-9,p.d-9,12,'#92b2a4');
    if(o.style==='coffee-cake')food(p,p.w/2-2,p.d/2-2,12,'cake');
    else if(o.style==='morning-toast')food(p,p.w/2-2,p.d/2-2,12,'bread');
    else if(o.style==='teapot')p.box(p.w/2-3,p.d/2-3,6,5,12,4,'#8eada1');
    else p.box(p.w/2-2,p.d/2-2,3,3,12,5,'#9ac8c1');
  },{height:21})];
  if(kind==='cafe-brew-bar')return[furniturePart(o,p=>{
    counter(p,'cafe-counter',true);p.box(4,2,Math.min(20,p.w-8),p.d-5,15,10,'#b6c6bd');
    p.front(5,p.d-3,18,Math.min(18,p.w-10),5,'#46636a');
    for(const x of [7,14]){p.front(x,p.d-2,16,1,4,'#d5e0d0');cup(p,x-1,p.d-6,15);}
    if(p.w>42){
      p.box(29,3,7,7,15,7,'#657c73');p.roundedBox(30,3,5,5,22,6,'#b9b296',1);
      p.top(31,4,3,3,28.1,'#826747');p.box(30,10,5,3,15,2,'#c7ccba');
    }
    if(p.w>58){
      p.box(42,3,10,9,15,2,'#917b58');p.roundedBox(44,5,5,5,17,5,'#afc7bf',1);
      p.top(45,6,3,3,22.1,'#7e6045');p.box(44,3,1,2,18,10,'#a3b7a8');
      p.box(43,3,8,2,27,1,'#d4c7a5');
    }
    if(p.w>68)for(let x=58;x<p.w-6;x+=9){
      for(let z=0;z<3;z++)p.roundedBox(x,4,5,5,15+z,1,CREAM,1);
      cup(p,x,10,15,'#a2b8a3');
    }
    for(let x=4;x<p.w-8;x+=15){p.front(x,p.d-1,3,12,8,'#b18b62');p.front(x+8,p.d-1,9,3,1,'#775f49');}
  },{height:34})];
  if(kind==='cafe-menu-board')return[furniturePart(o,p=>{
    for(const x of [3,p.w-5])p.box(x,Math.max(2,p.d/2),2,3,0,23,WOOD);
    p.box(2,Math.max(1,p.d/2-1),p.w-4,2,7,18,'#5a7868');
    for(let z=10;z<23;z+=4)p.front(4,p.d/2+1,z,p.w-8,1,'#dcdcc0');
  },{height:28})];
  if(kind==='cafe-cake-case'||kind==='bakery-showcase')return[furniturePart(o,p=>displayCase(p,kind.startsWith('bakery')),{height:24})];
  if(kind==='bakery-oven')return[furniturePart(o,p=>{
    p.box(1,1,p.w-2,p.d-2,0,27,'#a1aea8');p.front(3,p.d-1,5,p.w-6,13,'#5b6057',INK);
    p.front(5,p.d-1,7,p.w-10,7,'#b7915d');p.front(6,p.d-1,8,p.w-12,3,'#dab77b');
    p.front(3,p.d-1,20,p.w-6,4,'#d0d7c4');for(let x=5;x<p.w-5;x+=6)p.front(x,p.d-1,21,2,2,'#576e70');
  },{height:31})];
  if(kind==='bakery-pastry-table')return[furniturePart(o,p=>{
    table(p,11);for(let y=3;y<p.d-4;y+=8)for(let x=4;x<p.w-5;x+=9)food(p,x,y,11,o.style==='baguettes'?'baguette':'bread');
  },{height:18})];
  if(kind==='bakery-bread-rack')return[furniturePart(o,p=>{
    p.box(1,1,p.w-2,3,0,27,WOOD);for(const z of [5,14,23]){
      p.box(1,2,p.w-2,p.d-3,z,2,'#b58e60');for(let x=4;x<p.w-5;x+=9)food(p,x,4,z+2,'bread');
    }
  },{height:32})];
  if(kind==='bakery-tray-stand'||kind==='greengrocer-basket-rack')return[furniturePart(o,p=>{
    table(p,7);for(let z=7;z<15;z+=2){p.box(3,3,p.w-6,p.d-6,z,1,'#c5ae78');p.top(5,5,p.w-10,p.d-10,z+1.1,'#9c8659');}
  },{height:18})];
  if(kind==='greengrocer-produce-stand'||kind==='greengrocer-fruit-table')return[furniturePart(o,p=>produce(p,o.style,kind.includes('fruit')),{height:20})];
  if(['konbini-cooler','greengrocer-chill-case','cooler','konbini-ice-freezer'].includes(kind))return[furniturePart(o,p=>cooler(p,kind.includes('freezer')),{height:33})];
  if(kind==='bookstore-flat-table')return[furniturePart(o,p=>{
    table(p,11);for(let y=3;y<p.d-7;y+=10)for(let x=3,n=0;x<p.w-6;x+=9,n++){
      book(p,x,y,11,GOODS[(n+(o.style==='comics'?2:0))%5]);book(p,x,y,13,GOODS[(n+1)%5]);
    }
  },{height:19})];
  if(['bookstore-magazine-rack','konbini-magazine','magazine'].includes(kind))return[furniturePart(o,p=>{
    p.box(2,1,p.w-4,3,0,25,'#a98b60');
    for(const z of [5,14]){p.box(1,p.d-5,p.w-2,4,z,2,WOOD);for(let x=3,n=0;x<p.w-6;x+=7,n++){
      p.front(x,p.d-3,z+2,5,7,GOODS[n%5],INK);p.front(x+1,p.d-3,z+6,3,1,CREAM);
    }}
  },{height:29})];
  if(kind==='candy-jar-stand')return[furniturePart(o,p=>{
    table(p,9);for(let y=3;y<p.d-4;y+=7)for(let x=4,n=0;x<p.w-4;x+=6,n++){
      p.box(x,y,4,4,9,6,'#c0d4bc');p.front(x,y+4,11,4,3,GOODS[n%5]);p.box(x,y,4,4,15,1,'#a8ad90');
    }
  },{height:20})];
  if(kind==='candy-low-bins'||kind==='pharmacy-low-care')return[furniturePart(o,p=>{
    table(p,8);for(let y=3;y<p.d-5;y+=7)for(let x=3,n=0;x<p.w-5;x+=7,n++){
      p.box(x,y,6,6,8,2,WOOD);p.top(x+1,y+1,4,4,10.1,GOODS[n%5]);p.top(x+2,y+2,2,2,10.2,CREAM);
    }
  },{height:15})];
  if(kind==='candy-hanging-rack')return[furniturePart(o,p=>{
    p.box(1,1,p.w-2,2,0,26,WOOD);for(let x=3,n=0;x<p.w-5;x+=5,n++)for(const z of [6,15]){
      p.front(x,3,z,4,7,GOODS[(n+z)%5],INK);p.front(x+1,3,z+4,2,1,CREAM);
    }
    p.box(1,1,2,p.d-2,0,2,WOOD);p.box(p.w-3,1,2,p.d-2,0,2,WOOD);
  },{height:30})];
  if(kind.endsWith('-shelf')||kind==='shopshelf'||kind==='candy-box-rack')return[furniturePart(o,p=>{
    const books=kind.startsWith('bookstore'),height=kind.includes('picture')?18:books?30:kind.startsWith('pharmacy')?26:21;
    shelf(p,height,books?'books':'goods',kind.startsWith('pharmacy')?'#d1ddc7':books?WOOD:'#c1b28d');
    if(kind.startsWith('pharmacy'))p.front(4,p.d-1,height-1,p.w-8,2,'#7fa99b');
  },{height:34})];
  return undefined;
}
