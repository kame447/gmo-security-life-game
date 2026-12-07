import { projectWorld, type ViewHeading } from '../../core/projection';
import { avatarMouth, drawAvatarCloth, drawAvatarHead } from './player-identity';
import { stageLook } from '../player-sprite';
import { PixelArt, tint, type NativePixel } from './pixels';
import { PERSON_FRAME_COUNTS, type PersonAnchors, type PersonPose, type PersonProfile, type PixelPoint } from './types';

const ROOT_HALF = Math.SQRT1_2;
const FORWARD: Readonly<Record<ViewHeading, readonly [number, number]>> = {
  n: [0, -1], ne: [ROOT_HALF, -ROOT_HALF], e: [1, 0], se: [ROOT_HALF, ROOT_HALF],
  s: [0, 1], sw: [-ROOT_HALF, ROOT_HALF], w: [-1, 0], nw: [-ROOT_HALF, -ROOT_HALF],
};
export interface PersonPixels { pixels: readonly NativePixel[]; anchors: PersonAnchors; identity: string; frame: number }

function motion(pose: PersonPose): number {
  const count = pose.gesture === 'write' ? 2 : PERSON_FRAME_COUNTS[pose.action];
  return ((Math.floor(pose.frame) % count) + count) % count;
}

const softBrushes = new Map<number, readonly (readonly [number, number])[]>();

/** Rounded ends share one outline across a joint, instead of boxing each bone. */
function softStroke(art: PixelArt, points: readonly PixelPoint[], color: string, width: number): void {
  const offset = Math.floor(width / 2), radius = width / 2;
  const brush = softBrushes.get(width) ?? Array.from({ length: width * width }, (_, i) =>
    [i % width, Math.floor(i / width)] as const).filter(([x, y]) =>
    Math.hypot(x - (width - 1) / 2, y - (width - 1) / 2) <= radius);
  softBrushes.set(width,brush);
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i], b = points[i + 1], length = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    for (let n = 0; n <= length; n++) {
      const t = length ? n / length : 0, x = Math.round(a.x + (b.x - a.x) * t), y = Math.round(a.y + (b.y - a.y) * t);
      for (const [xx, yy] of brush) art.dot(x + xx - offset, y + yy - offset, color);
    }
  }
}

function silhouette(points: readonly PixelPoint[]): PixelPoint[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (a: PixelPoint, b: PixelPoint, c: PixelPoint) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const half = (list: readonly PixelPoint[]) => {
    const hull: PixelPoint[] = [];
    for (const p of list) {
      while (hull.length > 1 && cross(hull[hull.length - 2], hull[hull.length - 1], p) <= 0) hull.pop();
      hull.push(p);
    }
    return hull.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/** A small articulated body, rotated in ground space before its height is projected. */
export function humanPixels(profile: PersonProfile, pose: PersonPose): PersonPixels {
  const art = new PixelArt(), colors = profile.colors, edge = colors.o ?? '#3b302a';
  const f = FORWARD[pose.heading], right: readonly [number, number] = [f[1], -f[0]], frame = motion(pose);
  const seated = pose.action === 'seated' || pose.action === 'reading', riding = pose.action === 'ride';
  const moving = ['walk', 'run', 'dog-walk'].includes(pose.action), running = pose.action === 'run';
  const young = profile.age === 'child', teen = profile.age === 'teen';
  const stocky = profile.build === 'broad', petite = profile.build === 'petite', slim = profile.build === 'slim';
  const original = profile.legacyAvatar, originalLook = original ? stageLook(original.stage) : undefined;
  const shoulderWidth = original ? 4.5 : stocky ? 5 : slim || petite ? 3.5 : 4;
  const bodyHeight = original ? 8 : young ? petite ? 6 : 7 : teen ? 8 : profile.build === 'tall' ? 9 : 8;
  const hipHeight = originalLook ? 5 + originalLook.tall : young ? 7 : profile.build === 'tall' ? 9 : petite ? 7 : 8;
  const seat = pose.seat ?? { offsetX: 0, offsetY: 0, height: 8 };
  const offset = seated ? projectWorld(seat.offsetX, seat.offsetY) : { x: 0, y: 0 };
  const bob = moving && (frame === 1 || frame === 3) ? (running ? 2 : 1) : 0;
  const hipZ = seated ? seat.height : riding ? 11 : hipHeight + bob;
  const bodyFore = riding ? -3 : 0;
  const shoulderFore = bodyFore + (profile.build === 'stooped' || running ? 1 : 0);
  const shoulderZ = hipZ + bodyHeight - (profile.build === 'stooped' ? 1 : 0);
  const p = (across: number, forward: number, height: number): PixelPoint => ({
    x: Math.round(offset.x + right[0] * across + f[0] * forward),
    y: Math.round(offset.y + (right[1] * across + f[1] * forward) / 2 - height),
  });
  const front = f[1] >= 0, phase = [1, 0, -1, 0][frame];
  const hip = p(0, bodyFore, hipZ), head = p(0, shoulderFore, shoulderZ + 1);
  const faceSign=pose.heading.includes('e')?1:pose.heading.includes('w')?-1:0;
  const mouth=avatarMouth(profile,pose.heading,head,{x:head.x+faceSign*(pose.heading==='e'||pose.heading==='w'||pose.heading==='ne'||pose.heading==='nw'?4:2),y:head.y-3});
  const lowerColor = profile.bottom === 'pants' ? colors.p ?? colors.c : colors.s;
  const lowerShadow = profile.bottom === 'pants' ? colors.P ?? tint(lowerColor, -.25) : colors.S;
  const cloth = colors.c ?? '#7d9485', clothDark = colors.C ?? tint(cloth, -.26), clothLight = colors.L ?? tint(cloth, .22);
  const shoe = colors.k ?? '#4c4038', sole = colors.K ?? '#dedacb';
  const has = (name: PersonProfile['accessories'][number]) => profile.accessories.includes(name);

  // A quiet contact shadow remains at the real feet, never follows the head bob.
  art.ellipse(0, 0, riding ? 10 : 6, riding ? 3 : 2, '#3a51422c');

  const wheel = (fore: number) => {
    const center = p(0, fore, 4), rim: PixelPoint[] = [];
    for (let n = 0; n < 24; n++) {
      const a = n * Math.PI / 12;
      rim.push(p(0, fore + Math.cos(a) * 4, 4 + Math.sin(a) * 4));
    }
    for (let i = 0; i < rim.length; i++) art.line(rim[i], rim[(i + 1) % rim.length], '#30383e', 2);
    for (let n = 0; n < 4; n++) {
      const a = n * Math.PI / 2 + frame * Math.PI / 4;
      art.line(center, p(0, fore + Math.cos(a) * 3, 4 + Math.sin(a) * 3), '#bac9cc');
    }
    art.dot(center.x, center.y, '#617980');
  };
  if (riding) {
    wheel(-8); wheel(8);
    const tube = (a: readonly [number, number, number], b: readonly [number, number, number], light = false) => {
      art.line(p(...a), p(...b), '#244a53', 3); art.line(p(...a), p(...b), light ? '#70bfc0' : '#3b919e');
    };
    tube([0,-8,4],[0,-4,11]); tube([0,-8,4],[0,0,5]); tube([0,-4,11],[0,0,5]);
    tube([0,-4,11],[0,6,10],true); tube([0,0,5],[0,6,10]); tube([0,6,10],[0,8,4]);
    tube([0,6,10],[0,7,13]);
    art.line(p(-3,7,13),p(3,7,13),'#343c42',2);
    art.line(p(-2,-4,12),p(2,-4,12),'#514135',3);
    art.dot(p(0,-8,7).x,p(0,-8,7).y,'#d66b58');
    art.dot(p(0,8,9).x,p(0,8,9).y,'#fff0bc');
  }

  interface Leg { side: number; knee: PixelPoint; foot: PixelPoint; hip: PixelPoint; toe: PixelPoint; depth: number }
  const legs: Leg[] = [-1, 1].map(side => {
    if (riding) {
      const theta = frame * Math.PI / 2 + (side === -1 ? Math.PI : 0);
      const fore = Math.cos(theta) * 2, z = 5 + Math.sin(theta) * 2.5;
      return { side, hip: p(side * 2, -3, hipZ), knee: p(side * 2, 3 + fore / 2, (hipZ + z) / 2 + 1),
        foot: p(side * 2, fore, z), toe: p(side * 2, fore + 2, z), depth: right[1] * side * 2 + f[1] * fore };
    }
    if (seated) return { side, hip: p(side * 2, bodyFore, hipZ), knee: p(side * 2, 5, hipZ - 1),
      foot: p(side * 2, 6, 1), toe: p(side * 2, 8, 1), depth: right[1] * side * 2 + f[1] * 6 };
    const fore = moving ? phase * side * (running ? 5 : 3) : 0;
    const passing = moving && ((frame === 1 && side === -1) || (frame === 3 && side === 1));
    const lift = passing ? running ? 4 : 2 : running && (frame === 1 || frame === 3) ? 1 : 0;
    return { side, hip: p(side * 2, bodyFore, hipZ), knee: p(side * 2, fore * .65, hipHeight / 2 + lift),
      foot: p(side * 2, fore, 1 + lift), toe: p(side * 2, fore + 2, 1 + lift),
      depth: right[1] * side * 2 + f[1] * fore };
  }).sort((a,b) => a.depth - b.depth);
  for (const leg of legs) {
    const near = leg.depth >= 0, color = near ? lowerColor : lowerShadow;
    softStroke(art,[leg.hip,leg.knee,leg.foot],tint(color,-.32),4);
    softStroke(art,[leg.hip,leg.knee,leg.foot],color,2);
    softStroke(art,[leg.foot,leg.toe],edge,4); softStroke(art,[leg.foot,leg.toe],shoe,2);
    art.line({x:leg.foot.x,y:leg.foot.y+1},{x:leg.toe.x,y:leg.toe.y+1},sole);
    if (riding) art.line(p(leg.side, (frame % 2 ? 0 : (frame === 0 ? 2 : -2)) * leg.side, 5),leg.foot,'#384951');
  }

  interface Arm { side: number; shoulder: PixelPoint; elbow: PixelPoint; hand: PixelPoint; depth: number }
  const arms: Arm[] = [-1,1].map(side => {
    const across = side * shoulderWidth, swing = moving ? -phase * side * (running ? 4 : 2.5) : 0;
    const shoulder = p(across,shoulderFore,shoulderZ-2);
    let elbow: PixelPoint, hand: PixelPoint;
    if(pose.gesture==='trumpet'){
      elbow=p(across,3,shoulderZ-2);
      hand={x:mouth.x+(faceSign||1)*(side===-1?4:7),y:mouth.y+(side===-1?3:1)};
    }else if(pose.gesture==='clarinet'){
      elbow=p(across,2,shoulderZ-3);
      hand={x:mouth.x+(faceSign||1)*(side===-1?1:2),y:mouth.y+(side===-1?4:7)};
    }else if(pose.gesture==='paint'){
      elbow=side===1?p(across,3,shoulderZ-2):p(-shoulderWidth,2,hipZ+4);
      hand=side===1?p(shoulderWidth-1,7,shoulderZ+1):p(-3,4,hipZ+2);
    }else if(pose.gesture==='shoot'){
      elbow=p(across,2,shoulderZ+4);hand=p(side*3,3,shoulderZ+11);
    }else if(pose.gesture==='write'){
      elbow=p(side*4,3,hipZ+4);
      // Two world pixels survive integer rounding in the diagonal seated view.
      hand=side===1?p(2.5,9+frame*2,hipZ+7):p(-2.5,7,hipZ+6);
    }else if (riding) { elbow=p(side*4,3,shoulderZ-4);hand=p(side*3,7,13); }
    else if (seated) { elbow=p(side*4,2,hipZ+3);hand=p(side*2.5,pose.action==='reading'?6:4,hipZ+(pose.action==='reading'?4:1)); }
    else if (pose.action==='dog-walk'&&side===1) { elbow=p(across,1,hipZ+3);hand=p(across,4,hipZ+1); }
    else { elbow=p(across,swing*.55,shoulderZ-4);hand=p(across,swing,hipZ+1+(running?2:0)); }
    return {side,shoulder,elbow,hand,depth:right[1]*across+f[1]*swing};
  });
  const arm = (a: Arm) => {
    const lit=a.shoulder.x<hip.x, color=lit?cloth:clothDark;
    // Paint the whole sleeve outline first. An elbow must not cut a dark seam
    // through the upper arm, and its cap must not become a square shoulder pad.
    softStroke(art,[a.shoulder,a.elbow,a.hand],tint(color,-.32),4);
    softStroke(art,[a.shoulder,a.elbow,a.hand],color,2);
    art.rect(a.hand.x-1,a.hand.y-1,2,2,lit?colors.s:colors.S);
    if(has('watch')&&a.side===1)art.dot(a.hand.x,a.hand.y-2,'#d3be82');
  };
  for(const a of arms.filter(a=>a.depth<0))arm(a);
  if(has('satchel')||has('tote')){
    const bag=p(-shoulderWidth-1,bodyFore-1,hipZ+1);
    art.rect(bag.x-2,bag.y-2,5,6,edge);art.rect(bag.x-1,bag.y-1,3,4,has('tote')?'#d5bea0':'#7d654b');
    art.rect(bag.x-1,bag.y,3,1,'#ad8e62');
  }

  const waist = shoulderWidth - .7, depth=2;
  const ring = (w: number, d: number, fore: number, z: number): PixelPoint[] => Array.from({ length: 8 }, (_, i) =>
    p(Math.cos(i*Math.PI/4)*w,fore+Math.sin(i*Math.PI/4)*d,z));
  const volume = (rings: readonly PixelPoint[][], color: string, outline: string) => {
    const contour=silhouette(rings.flat());
    art.polygon(contour,color);
    const faces=[];
    for(let row=0;row+1<rings.length;row++)for(let i=0;i<8;i++){
      const a=(i+.5)*Math.PI/4, dx=right[0]*Math.cos(a)+f[0]*Math.sin(a),dy=right[1]*Math.cos(a)+f[1]*Math.sin(a);
      if(dy<-.01)continue;
      const next=(i+1)%8;
      faces.push({points:[rings[row][i],rings[row][next],rings[row+1][next],rings[row+1][i]],depth:dy,
        color:dx>.35?tint(color,-.14):dx<-.35?tint(color,.07):color});
    }
    for(const face of faces.sort((a,b)=>a.depth-b.depth))art.polygon(face.points,face.color);
    for(let i=0;i<contour.length;i++)art.line(contour[i],contour[(i+1)%contour.length],outline);
  };
  // The neck widens into sloped shoulders, then tapers at the waist. The single
  // outer contour and unoutlined shaded sides describe cloth around a body.
  volume([ring(2,1,shoulderFore,shoulderZ),ring(shoulderWidth,depth,shoulderFore,shoulderZ-2),
    ring(waist,depth,bodyFore,hipZ-1)],cloth,tint(cloth,-.42));
  const clothPoint=(x:number,z:number)=>p(x,bodyFore+(shoulderFore-bodyFore)*(z-hipZ)/(shoulderZ-hipZ)+
    (front?depth:-depth)*Math.sqrt(Math.max(.12,1-(x/shoulderWidth)**2)),z);
  const seam=(x1:number,z1:number,x2:number,z2:number,color:string,width=1)=>art.line(clothPoint(x1,z1),clothPoint(x2,z2),color,width);
  if(original){
    if(front)drawAvatarCloth(art,profile,clothPoint,waist,hipZ,shoulderZ);
    else seam(-waist+1,shoulderZ-3,waist-1,shoulderZ-3,tint(cloth,-.08));
  }else if(front){
    const shirt=colors.t??'#f2e7ce',trim=colors.W??'#d6c49a';
    if(['suit','blazer','uniform','coat','cardigan'].includes(profile.garment)){
      seam(-2,shoulderZ-1,0,shoulderZ-4,shirt);seam(2,shoulderZ-1,0,shoulderZ-4,shirt);
      if(['suit','blazer','uniform'].includes(profile.garment)){
        seam(0,shoulderZ-3,0,hipZ+2,colors.r??'#a45c52');
        seam(-3,shoulderZ-2,-1,hipZ+2,clothLight);seam(3,shoulderZ-2,1,hipZ+2,clothDark);
      }else for(let z=hipZ+1;z<shoulderZ-3;z+=2)seam(0,z,0,z,trim);
      seam(-waist+1,hipZ+1,-1,hipZ+1,clothDark);seam(1,hipZ+1,waist-1,hipZ+1,clothDark);
    }else if(profile.garment==='apron'){
      art.polygon([clothPoint(-2,shoulderZ-2),clothPoint(2,shoulderZ-2),clothPoint(waist-1,hipZ-1),clothPoint(-waist+1,hipZ-1)],colors.a??'#6a9480');
      seam(-2,shoulderZ-1,-2,hipZ+2,colors.A??'#507362');seam(2,shoulderZ-1,2,hipZ+2,colors.A??'#507362');
      seam(-2,hipZ+2,2,hipZ+2,colors.A??'#507362');
    }else if(profile.garment==='vest'){
      seam(-3,shoulderZ-2,-3,hipZ,colors.v??'#e4c04d',2);seam(3,shoulderZ-2,3,hipZ,colors.v??'#e4c04d',2);
      seam(-waist+1,hipZ+3,waist-1,hipZ+3,colors.V??'#e9e2c4');
    }else if(profile.garment==='overalls'){
      seam(-2,shoulderZ-1,-2,hipZ,colors.p??cloth,2);seam(2,shoulderZ-1,2,hipZ,colors.p??cloth,2);
      seam(-2,shoulderZ-3,2,shoulderZ-3,colors.p??cloth,2);seam(-2,shoulderZ-2,-2,shoulderZ-2,'#e4c987');
      seam(2,shoulderZ-2,2,shoulderZ-2,'#e4c987');
    }else if(profile.garment==='service'){
      seam(-waist,shoulderZ-4,waist,shoulderZ-4,colors.L??'#e9e4c8',2);
      seam(-2,shoulderZ-1,0,shoulderZ-3,'#f3e6d1');seam(2,shoulderZ-1,0,shoulderZ-3,'#f3e6d1');
    }else if(profile.garment==='shirt'){
      seam(-2,shoulderZ-1,2,shoulderZ-1,shirt);seam(-waist+1,shoulderZ-4,waist-1,shoulderZ-4,clothLight);
      if(profile.detail===1)seam(2,shoulderZ-3,3,shoulderZ-3,'#e3d9bb');
    }else{
      seam(0,shoulderZ-2,0,hipZ-1,colors.t??'#d9d0b4');
      seam(-waist+1,hipZ+2,-1,hipZ+2,clothDark);seam(1,hipZ+2,waist-1,hipZ+2,clothDark);
    }
    if(has('badge'))seam(-3,shoulderZ-3,-2,shoulderZ-3,'#eee2b9',2);
    if(has('lanyard')){
      seam(-2,shoulderZ-1,0,hipZ+3,'#91b5bd');seam(2,shoulderZ-1,0,hipZ+3,'#91b5bd');
      seam(0,hipZ+3,0,hipZ+2,'#f2e9d2',2);
    }
    if(has('necklace')){seam(-2,shoulderZ-1,0,shoulderZ-3,'#d9bd79');seam(0,shoulderZ-3,2,shoulderZ-1,'#d9bd79');}
  }else{
    seam(0,shoulderZ-2,0,hipZ+1,clothDark);
    if(['apron','vest'].includes(profile.garment))seam(-waist,hipZ+2,waist,hipZ+2,colors.A??'#8ca99b');
    if(profile.garment==='coat')seam(0,hipZ+2,1,hipZ-1,edge);
  }
  if(has('satchel'))art.line(p(shoulderWidth-1,bodyFore+(front?2:-2),shoulderZ-1),p(-waist,bodyFore+(front?2:-2),hipZ),'#6b533d');
  if(has('scarf')){
    art.line(p(-3,bodyFore,shoulderZ),p(3,bodyFore,shoulderZ),'#bd9d74',2);
    art.line(p(-2,bodyFore+2,shoulderZ),p(-2,bodyFore+2,shoulderZ-4),'#b59369',2);
  }
  if(profile.bottom==='skirt'||profile.bottom==='long-skirt'){
    const skirt=colors.z??colors.p??'#59677d', dark=colors.Z??tint(skirt,-.24);
    const longSkirt=profile.bottom==='long-skirt';
    // 中学・高校の制服のスカートは短め（膝上）にする（2026-12-08 のテストプレイの指示）。大人のスカートは変えない。
    // 主人公は脚が短い（腰の高さ5〜6）ので、すそを腰の1ドット下にする。中学の主人公は従来の丈（すそ4）と同じになる。
    const uniformSkirt=!longSkirt&&(profile.garment==='uniform'||profile.garment==='blazer')&&(young||teen);
    const uniformHem=Math.max(4,hipZ-(originalLook?1:2));
    const hemZ=riding?hipZ-(longSkirt?5:3):seated?(longSkirt?3:hipZ-1):longSkirt?3:uniformSkirt?uniformHem:4;
    const hemFore=(side:number)=>side===1&&riding?2:side===1&&seated?6:bodyFore+side*(depth+1);
    const skirtTop=(side:number,fore:number)=>p(side*waist,bodyFore+fore*depth,hipZ+1);
    const hemLift=(side:number)=>moving&&((frame===1&&side===-1)||(frame===3&&side===1))?1:0;
    const hemCenter=(hemFore(1)+hemFore(-1))/2,hemDepth=(hemFore(1)-hemFore(-1))/2;
    const topRing=ring(waist,depth,bodyFore,hipZ+1);
    const hemRing=Array.from({length:8},(_,i)=>{
      const x=Math.cos(i*Math.PI/4),fore=Math.sin(i*Math.PI/4);
      return p(x*(waist+1),hemCenter+fore*hemDepth+(moving?phase*x:0),hemZ+hemLift(Math.sign(x)));
    });
    volume([topRing,hemRing],skirt,tint(skirt,-.36));
    const seen=front?1:-1;
    for(const x of [-2,2]){
      const hemX=x+.5*Math.sign(x),curve=Math.sqrt(Math.max(0,1-(hemX/(waist+1))**2));
      art.line(p(x,bodyFore+seen*depth*.8,hipZ),p(hemX,hemCenter+seen*hemDepth*curve+(moving?phase*Math.sign(x):0),
        hemZ+hemLift(Math.sign(x))+1),front?dark:tint(skirt,.09));
    }
    if(seated||riding)art.line(skirtTop(-1,1),skirtTop(1,1),tint(skirt,.18));
  }
  for(const a of arms.filter(a=>a.depth>=0))arm(a);

  if(has('cane')&&!riding&&!seated){
    const hand=arms[1].hand,end=p(shoulderWidth+1,3,0);
    art.line(hand,end,'#72553c',2);art.line({x:hand.x-2,y:hand.y},hand,'#a27c4d',2);art.dot(end.x,end.y,'#3c3935');
  }
  if(pose.action==='reading'){
    const z=hipZ+4, open=frame===1?1:0;
    art.polygon([p(-4,4,z+1),p(0,5,z),p(0,8,z-1),p(-4,7,z)],'#e7d8b6','#665d4e');
    art.polygon([p(0,5,z),p(4,4,z+1+open),p(4,7,z+open),p(0,8,z-1)],'#f5ead0','#665d4e');
    for(const zz of [0,1])art.line(p(-3,5+zz,z),p(-1,6+zz,z-1),'#ab9b7c');
    if(open)art.line(p(1,5,z+1),p(2,7,z),'#c8bda2');
  }
  if(original || profile.legacyNpcHead)drawAvatarHead(art,profile,pose.heading,head);
  else drawHead(art,profile,pose.heading,head);
  if(pose.gesture){
    for(const a of arms.sort((a,b)=>a.depth-b.depth))arm(a);
    // Fingers sit on the held object; the crossing forearm must not erase either grip.
    for(const a of arms)art.rect(a.hand.x-1,a.hand.y-1,2,2,a.shoulder.x<hip.x?colors.s:colors.S);
  }
  const left=arms.find(a=>a.side===-1)!.hand,rightHand=arms.find(a=>a.side===1)!.hand;
  const leftFoot=legs.find(leg=>leg.side===-1)!.foot,rightFoot=legs.find(leg=>leg.side===1)!.foot;
  const prop=pose.gesture==='trumpet'||pose.gesture==='clarinet'?mouth:pose.gesture==='paint'||pose.gesture==='write'?rightHand:
    pose.gesture==='shoot'?{x:Math.round((left.x+rightHand.x)/2),y:Math.round((left.y+rightHand.y)/2)-3}:undefined;
  return {pixels:art.all(),identity:profile.identity,frame,anchors:{feet:{x:0,y:0},hip,leftHand:left,rightHand,
    leashHand:rightHand,head:{x:head.x,y:head.y-7},mouth,prop,leftFoot,rightFoot,
    ...(riding?{handlebar:{left:p(-3,7,13),right:p(3,7,13)},pedals:{left:leftFoot,right:rightFoot}}:{})}};
}

/** Five independently constructed head views; light always falls from screen upper-left. */
function drawHead(art:PixelArt,profile:PersonProfile,heading:ViewHeading,neck:PixelPoint):void{
  const c=profile.colors,outline=c.o??'#3b302a',hair=c.h??'#62503a',dark=c.d??tint(hair,-.3),light=c.H??tint(hair,.25);
  const sx=heading.includes('e')?1:heading.includes('w')?-1:0;
  const view=heading==='s'?'front':heading==='n'?'back':heading==='e'||heading==='w'?'side':heading==='se'||heading==='sw'?'front-quarter':'back-quarter';
  const kid=profile.age==='child',wide=profile.face==='round'||profile.face==='square',w=wide?6:5;
  const at=(x:number,y:number):PixelPoint=>({x:neck.x+x,y:neck.y+y});
  const dot=(x:number,y:number,color:string)=>art.dot(neck.x+x,neck.y+y,color);
  const rect=(x:number,y:number,ww:number,hh:number,color:string)=>art.rect(neck.x+x,neck.y+y,ww,hh,color);
  const poly=(points:readonly (readonly[number,number])[],color:string,edge?:string)=>art.polygon(points.map(([x,y])=>at(x,y)),color,edge);
  const line=(x:number,y:number,xx:number,yy:number,color:string,width=1)=>art.line(at(x,y),at(xx,yy),color,width);
  const top=kid?-14:-13, jaw=profile.face==='angular'?2:profile.face==='square'?4:3;
  rect(-1,-1,3,3,c.S);
  // Long locks hang beside the jaw. Keeping the middle open avoids a dark beard-like band.
  if(profile.hair==='long'||profile.hair==='bob'){
    const end=profile.hair==='long'?4:profile.hair==='bob'?0:1;
    if(view==='back'||view==='back-quarter')poly([[-w+1,top+5],[w-1,top+5],[w+1,end-1],[w-1,end+1],[-w,end+1],[-w-1,end-2]],dark,outline);
    else {
      poly([[-w+1,top+5],[-w+2,-3],[-w+2,end],[-w,end+1],[-w-1,end-2],[-w-1,-7]],dark,outline);
      poly([[w-1,top+5],[w+1,-7],[w+1,end-1],[w-1,end+1],[w-2,end],[w-2,-3]],dark,outline);
    }
    line(-w,top+7,-w,end-1,hair);line(w-1,top+8,w,end-1,dark);
  }
  if(profile.hair==='bun'){
    poly([[-3,top-3],[0,top-4],[3,top-2],[3,top],[1,top+2],[-3,top+1]],hair,outline);
    line(-2,top-2,0,top-3,light);
  }
  poly([[-3,top],[2,top],[w,top+2],[w+1,-7],[w,-3],[jaw,-1],[-jaw,-1],[-w,-3],[-w-1,-7],[-w,top+3]],hair,outline);
  if(view==='front'){
    poly([[-w+1,-9],[w-1,-9],[w,-6],[w-1,-3],[jaw-1,-1],[-jaw+1,-1],[-w+1,-3],[-w,-6]],c.s);
    line(w-1,-7,w-1,-3,c.S);line(-jaw+1,-1,jaw-1,-1,c.S);
    rect(-w-1,-6,2,3,c.s);rect(w,-6,2,3,c.S);
  }else if(view==='front-quarter'){
    const q=sx;
    poly([[-q*2,-10],[q*(w-1),-9],[q*(w+1),-6],[q*w,-3],[q*2,-1],[-q*3,-2],[-q*4,-5]],c.s);
    line(-q*3,-7,-q*3,-3,q>0?c.s:c.S,2);
    line(q*(w+1),-6,q*(w+1),-5,c.S);
    rect(-q*4-(q>0?1:0),-6,2,3,q>0?c.s:c.S);
  }else if(view==='side'){
    const q=sx;
    poly([[q,-10],[q*(w-1),-9],[q*(w-1),-7],[q*(w+1),-6],[q*w,-5],[q*(w-1),-3],[q*2,-1],[-q,-2],[-q*2,-6]],c.s);
    rect(-1,-6,2,3,c.S);dot(0,-5,c.s);line(q*2,-1,q*(w-1),-3,c.S);
  }else if(view==='back-quarter'){
    poly([[sx*(w-2),-8],[sx*(w+1),-7],[sx*(w+1),-5],[sx*w,-3],[sx*2,-2]],sx>0?c.s:c.S);
    rect(sx*(w-2)-(sx<0?1:0),-6,2,3,c.S);
  }else{
    rect(-2,-2,4,2,c.S);line(-w+2,-3,w-2,-3,dark);
  }
  // Crown and fringe are cut, not merely recoloured: each hairstyle changes the contour.
  const part=profile.part;
  if(profile.hair==='spiky'){
    poly([[-w,top+4],[-w-1,top+1],[-3,top+2],[-2,top-2],[0,top],[3,top-2],[3,top+1],[w+1,top],[w,top+6],[2,top+5],[0,top+7],[-2,top+4]],hair,outline);
  }else if(profile.hair==='crop'){
    poly([[-w,top+3],[-3,top],[2,top],[w,top+3],[w-1,top+5],[2,top+4],[0,top+5],[-3,top+4],[-w,top+6]],hair);
    line(-w+1,top+3,-2,top+1,light);
  }else if(profile.hair==='part'||profile.hair==='swept'){
    poly([[-w,top+5],[-w,top+3],[-2,top],[3,top+1],[w,top+4],[w,top+7],[part*2,top+5],[part,top+3],[-part*2,top+6]],hair);
    line(part,top+2,part*3,top+5,dark);line(-w+2,top+3,-1,top+1,light,2);
    if(profile.hair==='swept')poly([[-part*2,top+2],[part*3,top],[part*(w+1),top+3],[part*3,top+6]],hair,outline);
  }else if(profile.hair==='wave'){
    poly([[-w-1,top+4],[-w,top+1],[-3,top+1],[-2,top-1],[1,top],[3,top],[w+1,top+3],[w,top+6],[3,top+5],[1,top+7],[-1,top+5],[-3,top+6]],hair,outline);
    line(-w+1,top+3,-3,top+2,light);line(-1,top+2,1,top+3,light);
  }else{
    poly([[-w,top+5],[-w,top+3],[-3,top],[2,top],[w,top+3],[w,top+7],[2,top+6],[part,top+4],[-part*2,top+7],[-w,top+7]],hair);
    line(-w+2,top+3,-2,top+1,light,2);line(-w,top+7,-w+1,-3,light);
    if(profile.hair==='bob'){
      rect(-w,-6,2,5,hair);rect(w-1,-6,2,5,dark);line(-w,-1,-w+2,-1,outline);line(w-2,-1,w,-1,outline);
    }
  }
  // Directional hair light stays on the upper-left, including west-facing portraits.
  line(-w+2,top+2,-2,top+1,light);dot(-w+1,top+4,light);
  line(w,top+5,w,-4,dark);
  if(view==='back'||view==='back-quarter'){
    line(-2,top+3,0,-5,hair);line(2,top+5,1,-3,dark);
    if(profile.detail===2)line(-w+2,-5,-w+3,-3,light);
  }
  if(profile.hair==='tied'||profile.hair==='ponytail'){
    const q=sx===0?-part:-sx,high=profile.hair==='tied'?-10:-7;
    poly([[q*(w-1),high],[q*(w+2),high+1],[q*(w+3),high+5],[q*(w+2),high+8],[q*w,high+6],[q*(w+1),high+3]],hair,outline);
    line(q*(w+1),high+2,q*(w+2),high+5,q<0?light:dark);
    rect(q*(w+1)-(q>0?1:0),high,2,2,c.r??'#ce8a61');
  }
  const faceVisible=view==='front'||view==='front-quarter'||view==='side';
  if(faceVisible){
    const eyeY=-6, eyes: {x:number;near:boolean}[] = view==='front'?
      [{x:profile.eyes==='wide'?-3:-2,near:true},{x:profile.eyes==='wide'?3:2,near:true}]:
      view==='front-quarter'?[{x:sx*0,near:false},{x:sx*4,near:true}]:[{x:sx*4,near:true}];
    for(const eye of eyes){
      dot(eye.x,eyeY,c.e);if(profile.eyes!=='narrow')dot(eye.x,eyeY+1,c.e);
      if(kid&&eye.near&&profile.eyes==='open')dot(eye.x,eyeY,c.w);
      if(profile.eyes==='calm'||profile.eyes==='narrow')dot(eye.x-(sx||1),eyeY-1,dark);
    }
    const mouth=view==='front'?0:sx*(view==='side'?4:2);
    line(mouth,-3,mouth+(view==='front'?1:0),-3,c.m??c.S);
    if(view==='front')dot(1,-5,c.S);else dot(sx*5,-5,c.S);
    if(kid&&profile.eyes!=='narrow'){dot(view==='front'?-4:-sx,-4,c.b);if(view==='front')dot(4,-4,c.b);}
    if(profile.detail===3)dot(view==='front'?-3:sx,-3,c.S);
    if(profile.age==='senior'){dot(-3,-3,c.S);dot(view==='front'?4:sx*4,-4,c.S);}
    if(profile.accessories.includes('round-glasses')||profile.accessories.includes('square-glasses')){
      for(const eye of eyes){
        const x=eye.x;
        line(x-1,eyeY-1,x+1,eyeY-1,'#665e50');line(x-1,eyeY+2,x+1,eyeY+2,'#665e50');
        dot(x-2,eyeY,'#665e50');dot(x+2,eyeY+1,'#665e50');
        if(profile.accessories.includes('square-glasses')){dot(x-2,eyeY+1,'#665e50');dot(x+2,eyeY,'#665e50');}
      }
      if(eyes.length===2)line(eyes[0].x+1,eyeY,eyes[1].x-1,eyeY,'#665e50');
    }
  }
  if(profile.accessories.includes('hairpin'))line(-w+1,top+6,-w+3,top+6,'#d7b672');
  if(profile.accessories.includes('ribbon')&&profile.hair!=='tied'){
    const q=sx===0?-part:-sx;rect(q*(w-1),top+4,2,2,c.r??'#d2985e');dot(q*(w+1),top+3,c.R??'#a96c47');
  }
  if(profile.accessories.includes('earrings')&&view!=='back')dot(sx===0?-w:-sx*(w-1),-3,'#e1c482');
  if(profile.accessories.includes('cap')){
    const cap=c.u??'#577674',shade=c.U??'#3e595a';
    poly([[-w,top+5],[-w,top+2],[-2,top-1],[3,top],[w,top+3],[w,top+6]],cap,outline);
    line(-w+1,top+2,-2,top, tint(cap,.22));
    const q=sx||1;
    if(view==='front')poly([[-w,top+5],[w,top+5],[w+1,top+7],[-w-1,top+7]],shade,outline);
    else if(view!=='back')poly([[q*2,top+5],[q*(w+3),top+6],[q*(w+2),top+8],[q,top+7]],shade,outline);
    if(view==='front'||view==='front-quarter')dot(sx*2,top+3,c.Y??'#e4cf89');
  }
}
