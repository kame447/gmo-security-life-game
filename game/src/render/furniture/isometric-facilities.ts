import type { ObjectDef } from '../../core/types';
import { drawProjectedSignText } from '../projected-sign-text';
import { CREAM, GOODS, INK, cup, furniturePart, table, type FurnitureArtPart, type FurniturePainter } from './isometric-common';

/** 駅のトイレの札のピクトグラム（校内の札と同じ形）。 */
const TOILET_PICTOGRAMS: Readonly<Record<string, readonly string[]>> = {
  '♂': ['...###...', '...###...', '...###...', '.........', '.#######.', '#.#####.#', '#.#####.#', '#.#####.#', '..#####..', '..##.##..', '..##.##..', '..##.##..'],
  '♀': ['...###...', '...###...', '...###...', '.........', '..#####..', '.#.###.#.', '#..###..#', '#.#####.#', '.#######.', '#########', '...#.#...', '...#.#...'],
};

const letters: Record<string, readonly string[]> = {
  S:['###','#..','###','..#','###'],T:['###','.#.','.#.','.#.','.#.'],A:['.#.','#.#','###','#.#','#.#'],
  F:['###','#..','##.','#..','#..'],W:['#.#','#.#','#.#','###','.#.'],C:['.##','#..','#..','#..','.##'],
};
function smallLabel(p:FurniturePainter,text:string,y:number,z:number):void {
  const width=text.length*4-1,x=Math.floor((p.w-width)/2);
  p.front(Math.max(0,x-2),y,z-6,Math.min(p.w,width+4),8,'#5e7b6a');
  for(const [n,ch]of [...text].entries())for(const [yy,row]of (letters[ch]??[]).entries())
    for(const [xx,dot]of [...row].entries())if(dot==='#')p.front(x+n*4+xx,y,z-yy,1,1,CREAM);
}

/** Shop and station fixtures use the same ground projection as their walkable plans. */
export function facilityFurniture(o: ObjectDef, kind: string): FurnitureArtPart[] | undefined {
  const part = (paint: (p: FurniturePainter) => void, height = 34, decal = false) =>
    [furniturePart(o, paint, { height, decal })];
  if (kind === 'facility-partition') return part(p => {
    // 中の見えない小部屋（駅のトイレなど）。区画全体を壁の高さの箱でふさぎ、上から中が見えないようにする。
    if (o.style === 'room' || o.style === 'toilet-room') {
      p.box(0, 0, p.w, p.d, 0, 25, '#d6d3bb');
      p.box(0, 0, p.w, p.d, 25, 2, '#e6dfc6');
      p.front(0, p.d, 1, p.w, 2, '#8e8b76');
      if (o.style === 'toilet-room') {
        // 見えている手前の面に、男女のピクトグラムの札を掲げる（扉は奥の面にある）。
        p.front(3, p.d, 8, 26, 15, '#f0f1e6', INK);
        drawProjectedSignText(p.raw.c, '♂♀', 16, 0, (x, yy) => p.raw.point(p.transform([x, p.d + .1, 21 - yy])),
          { ink: '#2f4a55', fontSize: 12, glyphs: TOILET_PICTOGRAMS });
      }
      return;
    }
    const y = Math.floor(p.d / 2) - 2, wood = o.style === 'lattice', glass = o.style === 'glass';
    const height = o.style === 'low' ? 10 : glass || wood ? 22 : 25;
    p.box(0, y, p.w, 4, 0, glass ? 8 : wood ? 3 : height, wood ? '#9c7550' : '#d6d3bb');
    if (glass) {
      p.face([[1,y+1,8],[p.w-1,y+1,8],[p.w-1,y+1,height],[1,y+1,height]], '#b1d0c175');
      p.line([1,y+1,height],[p.w-1,y+1,height], '#9eafa0', 2);
    }
    if (wood || glass) for (let x = 1; x < p.w; x += wood ? 5 : 16)
      p.box(x,y,1,4,glass ? 8 : 3,height-(glass ? 8 : 3),wood ? '#9c7550' : '#bdc7b8');
    p.box(0,y,p.w,4,height,2,wood ? '#bc9464' : '#e6dfc6');
    p.front(0,y+4,1,p.w,2,'#8e8b76');
    if(o.style==='staff'&&p.w>=24)smallLabel(p,'STAFF',y+4,height-5);
  });
  if (kind === 'facility-door') return part(p => {
    p.top(0,0,p.w,p.d,.1,o.style === 'toilet' ? '#b5c5bb' : '#b4a485');
    const y = p.d / 2;
    for (const x of [1,p.w-3]) p.box(x,y-2,2,4,0,26,'#a18f71');
    p.box(0,y-2,p.w,4,25,3,'#d9cfaf');
    // Open sliding leaf: the full-width threshold is walkable, never a closed decorative door.
    p.box(2,y-1,3,2,1,23,'#cfb990');
    if (o.style === 'toilet') {
      smallLabel(p,'WC',y+2,31);
    } else p.front(5,y+2,25,Math.max(4,p.w-10),3,'#6b796a');
  },36,true);
  if (kind === 'facility-washbasin') return part(p => {
    p.box(2,2,p.w-4,p.d-4,0,11,'#b4c9be');
    p.roundedBox(1,1,p.w-2,p.d-2,11,2,'#e5e9db',2);
    p.top(4,4,p.w-8,p.d-8,13.1,'#8badae',INK);
    p.line([p.w/2,3,13],[p.w/2,3,18],'#cbd8ce',2);
    p.line([p.w/2,3,18],[p.w/2,6,18],'#e2e8d8',2);
    p.box(2,1,p.w-4,1,17,10,'#b6c9bb');
    p.front(3,2,18,p.w-6,8,'#98bac0');
  });
  if (kind === 'facility-stock-rack') return part(p => {
    const d = p.d-2;
    for (const z of [2,13,24]) {
      p.box(1,1,p.w-2,d,z,2,'#acb6a4');
      for (let x=3,n=0;x<p.w-7;x+=10,n++) {
        p.box(x,3,8,Math.max(5,d-4),z+2,7,n%2 ? '#c49c6b' : '#d1b17d');
        p.top(x+3,3,2,Math.max(5,d-4),z+9.1,'#e4c88f');
        p.front(x+2,p.d-3,z+4,4,3,'#eee0b9');
      }
    }
    for (const x of [1,p.w-3]) for (const y of [1,p.d-3]) p.box(x,y,2,2,0,34,'#94a598');
  },38);
  if (kind === 'konbini-gondola') return part(p => {
    // The low center spine exposes two separate product faces, unlike a wall bookcase.
    const y = Math.floor(p.d/2), colors = o.style === 'daily' ? ['#8eaaa2','#d5bc77','#7e9fae'] : GOODS;
    p.box(1,1,p.w-2,p.d-2,0,2,'#b5baaa');
    p.box(1,y-1,p.w-2,2,2,17,'#c5c9b8');
    for (const z of [3,10]) {
      p.box(1,1,p.w-2,p.d-2,z,1,'#e1dfc9');
      const products: {x:number;y:number;n:number;depth:number}[] = [];
      for (const row of [2,p.d-6]) for (let x=3,n=0;x<p.w-5;x+=5,n++) {
        const point=p.transform([x,row,0]);products.push({x,y:row,n,depth:point[0]+point[1]});
      }
      for (const a of products.sort((a,b)=>a.depth-b.depth)) {
        p.box(a.x,a.y,3,4,z+1,o.style==='lunch'?3:5,colors[(a.n+z)%colors.length]);
        p.top(a.x,a.y,3,4,z+(o.style==='lunch'?4.1:6.1),o.style==='lunch'?'#d7e1cf':colors[(a.n+z)%colors.length]);
        p.front(a.x,a.y+4,z+2,3,1,CREAM);
        p.back(a.x,a.y,z+2,3,1,CREAM);
      }
      for (const yy of [1,p.d-1]) p.line([2,yy,z+1],[p.w-2,yy,z+1],'#74a994');
    }
    for (const x of [1,p.w-3]) p.box(x,1,2,p.d-2,2,17,'#c8cdbb');
    p.box(1,y-1,p.w-2,2,19,1,'#e7e3cd');
  },25);
  if (kind === 'service-prep') return part(p => {
    p.box(1,1,p.w-2,p.d-2,0,13,'#a7b6a9');p.box(0,0,p.w,p.d,13,2,'#d4ded1');
    for (let x=3;x<p.w-6;x+=13) {
      p.front(x,p.d-1,3,11,8,'#b9c9bb');p.front(x+7,p.d-1,8,3,1,'#617b75');
    }
    if (o.style==='sink') {
      for (let x=3;x<p.w-9;x+=15) {p.top(x,3,11,p.d-6,15.1,'#729395',INK);p.top(x+2,5,7,p.d-10,15.2,'#91adab');}
      p.line([p.w/2,2,15],[p.w/2,2,23],'#b7cac0',2);p.line([p.w/2,2,23],[p.w/2,6,23],'#e1e7d7',2);
    } else if(o.style==='hob') {
      for (let x=4;x<p.w-7;x+=12) {
        p.top(x,3,8,8,15.1,'#455d5a');p.roundedBox(x+1,4,6,6,15,4,'#b6c5bb',2);
        p.top(x+2,5,4,4,19.1,'#c4a16e');p.line([x+7,8,17],[x+10,8,17],'#647972',2);
      }
      p.box(1,1,p.w-2,2,15,9,'#c3cfc3');
      p.box(1,1,p.w-2,8,30,3,'#b3c2b5');
    } else {
      p.top(4,3,Math.min(13,p.w-8),9,15.1,'#e6d3a4');
      p.line([6,6,15.2],[13,6,15.2],'#91a79c');
      for(let x=22;x<p.w-6;x+=7)cup(p,x,4,15);
    }
  },37);
  if (kind === 'service-pass-counter') return part(p => {
    p.box(1,1,p.w-2,p.d-2,0,13,'#aa8259');p.box(0,0,p.w,p.d,13,2,'#d9ba82');
    for(let x=4;x<p.w-6;x+=13) {p.roundedBox(x,4,8,7,15,1,'#e5ddbf',2);cup(p,x+2,5,16);}
    p.front(3,p.d-1,3,p.w-6,8,'#b38d61');
  },25);
  if (kind === 'izakaya-tatami') return part(p => {
    p.top(0,0,p.w,p.d,.1,'#aeb777');
    for(let y=0;y<p.d;y+=16)for(let x=0;x<p.w;x+=32) {
      p.top(x+1,y+1,Math.min(30,p.w-x-1),Math.min(14,p.d-y-1),.2,(x+y)%64?'#b4bd81':'#bfc68b');
      p.top(x,y,Math.min(32,p.w-x),2,.3,'#687e58');
      for(let yy=y+4;yy<Math.min(y+16,p.d);yy+=3)p.line([x+2,yy,.3],[Math.min(x+30,p.w),yy,.3],'#a7b477');
    }
  },2,true);
  if (kind === 'izakaya-zabuton') return part(p => {
    p.roundedBox(2,2,p.w-4,p.d-4,0,2,o.style==='indigo'?'#657f8b':'#ae6e59',2);
    p.top(4,4,p.w-8,p.d-8,2.1,o.style==='indigo'?'#7b95a0':'#bf8067');
    p.dot([p.w/2,p.d/2,2.2],o.style==='indigo'?'#637c88':'#a86b56');
  },4,true);
  if (kind === 'izakaya-table') return part(p => {
    table(p,7,'#9f704d');
    for(let x=4,n=0;x<p.w-9;x+=14,n++) {
      p.roundedBox(x,3,8,7,7,1,'#e8ddbc',2);
      p.roundedBox(x+2,5,4,3,8,2,n%2?'#b6b36e':'#b98959',1);
      p.line([x,12,7.3],[x+8,12,7.3],'#d9bd83');p.line([x,14,7.3],[x+8,14,7.3],'#d9bd83');
      cup(p,x+9,3,7,'#9eafa1');
    }
  },16);
  if (kind === 'izakaya-shoe-rack') return part(p => {
    p.box(1,1,p.w-2,2,0,16,'#9e7950');
    for(const z of [1,8,15]) {p.box(1,1,p.w-2,p.d-2,z,1,'#bf9867');
      if(z<15)for(let x=3;x<p.w-7;x+=9)for(const dx of [0,4])p.roundedBox(x+dx,p.d-9,3,6,z+1,2,'#58685f',1);}
    for(const x of [1,p.w-3])p.box(x,1,2,p.d-2,0,16,'#a78055');
  },20);
  if (kind === 'station-ticket-machine') return part(p => {
    // 自動販売機に見えないよう、腰の高さの機械に斜めの画面・硬貨口・切符の取り出し口を付け、
    // 上に運賃表（路線図）と「きっぷ」の札を掲げる（2026-12-08 のテストプレイの指摘）。
    const front=p.d-1;
    p.box(1,3,p.w-2,p.d-4,0,15,'#cfd7d4');
    p.face([[2,front-3,15],[p.w-2,front-3,15],[p.w-2,front-1,12],[2,front-1,12]],'#b9c4c0');
    p.front(3,front,8,p.w-6,5,'#2f5f74',INK);
    p.front(4,front,11,Math.max(4,p.w-12),1,'#8cc3d2');
    p.front(4,front,9,Math.max(3,Math.floor((p.w-8)/3)),1,'#d7e8c9');
    p.front(p.w-7,front,9,3,3,'#e3dcc4');p.front(p.w-6,front,10,1,1,'#3a4744');
    p.front(4,front,3,p.w-8,2,'#3a4744');p.front(5,front,3,p.w-10,1,'#a1aaa6');
    p.front(1,front,0,p.w-2,1,'#8b9692');
    // 運賃表：壁ぎわの白い板に路線の線と駅の点。
    p.box(1,1,p.w-2,2,17,13,'#f3f1e6');
    p.front(2,3,22,p.w-4,1,'#c4544f');p.front(2,3,25,p.w-4,1,'#3f7fb0');
    for(let x=4;x<p.w-3;x+=6){p.front(x,3,21,2,3,'#2f3b3a');p.front(x+3,3,24,2,3,'#2f3b3a');}
    p.box(1,1,p.w-2,2,30,11,'#2f5f74');
    drawProjectedSignText(p.raw.c,'きっぷ',p.w/2,0,(x,yy)=>p.raw.point(p.transform([x,3.1,40-yy])),{ink:'#f6f2df',fontSize:8,gap:1,maxWidth:p.w-4});
  },48);
  if (kind === 'ticket-window-counter') return part(p => {
    p.box(1,1,p.w-2,p.d-2,0,12,'#99b1a0');p.box(0,0,p.w,p.d,12,2,'#d7cfad');
    const center=p.w/2;
    // The central opening keeps the station worker visible and reachable across one tile.
    for (const [x,w] of [[1,center-7],[center+7,center-8]]) {
      p.face([[x,2,14],[x+w,2,14],[x+w,2,30],[x,2,30]],'#adc9ba70');
      p.box(x,1,1,2,14,16,'#98aa99');p.box(x+w,1,1,2,14,16,'#98aa99');
    }
    p.box(0,1,p.w,2,29,3,'#afc0a9');
    p.top(center-5,p.d-7,10,5,14.1,'#788c75');p.top(center-3,p.d-6,5,3,14.2,'#eee0b9');
    p.front(4,p.d-1,4,p.w-8,4,'#cad6be');
  },36);
  if (kind === 'station-notice') return part(p => {
    for(const x of [2,p.w-4])p.box(x,p.d/2,2,2,0,30,'#839b8b');
    p.box(1,p.d/2-1,p.w-2,2,11,22,'#d4dcc3');
    p.front(3,p.d/2+1,13,p.w-6,17,'#ebe5c8');
    for(let x=5,n=0;x<p.w-8;x+=9,n++) {p.front(x,p.d/2+1,23,6,5,n%2?'#8ba995':'#a5bfc0');
      for(const z of [16,19,21])p.front(x,p.d/2+1,z,6,1,'#a7b49c');}
    p.front(3,p.d/2+1,30,p.w-6,2,'#739c82');
  },38);
  if (kind === 'facility-service-bin') return part(p => {
    for(let x=1,n=0;x<p.w-7;x+=9,n++) {
      p.roundedBox(x,3,8,p.d-5,0,12,'#b5c3b1',1);
      p.box(x,3,8,p.d-5,12,2,n%2?'#91a9a0':'#a9b277');
      p.top(x+2,5,4,3,14.1,'#526e65');p.front(x+2,p.d-2,5,4,3,'#e8e1c2');
    }
  },18);
  return undefined;
}
