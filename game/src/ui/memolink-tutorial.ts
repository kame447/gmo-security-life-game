import { OpponentPuzzle } from '../phone/installed-apps';
import { memoCardArt, memoCardName } from './memolink-art';

const el = <K extends keyof HTMLElementTagNameMap>(tag:K,cls='',text?:string):HTMLElementTagNameMap[K] => {
  const node=document.createElement(tag);node.className=cls;if(text!==undefined)node.textContent=text;return node;
};
const button=(text:string,fn:()=>void,cls='social-button')=>{
  const node=el('button',cls,text);node.type='button';node.addEventListener('click',fn);return node;
};

/** Three guided pairs from a deterministic practice board. Uses the actual scoring and charge rules. */
export function renderMemoLinkTutorial(onDone:()=>void):HTMLElement {
  const root=el('section','memo-tutorial');root.dataset.memoTutorial='';
  // Fisher–Yates with the maximum index leaves pairs at i and i+6.
  const practice=new OpponentPuzzle(()=>0.999999,8,12);
  const positions=[1,0,2,7,6,8];
  const pairs=[[1,7],[0,6],[2,8]];
  const steps=[
    {title:'カードをそろえよう',body:'光っているカードを順番に2枚めくってみよう。同じ絵柄なら2 pt。違う絵柄なら相手の番に交代します。'},
    {title:'コンボとゴールド',body:'ペアを取ると続けてめくれます。2組目からはコンボで毎回 +1 pt。星のペアは通常より1 pt 高い3 ptです。'},
    {title:'リンクチャージ',body:'自分の番で1枚目をめくる前に、1試合に1度だけ使えます。次のペアに成功すると自分に +3 pt、失敗すると相手に +2 pt。'},
  ];
  const draw=()=>{
    const keepFocus=root.contains(document.activeElement);
    root.replaceChildren();
    const step=practice.playerScore,finished=step===pairs.length;
    root.dataset.tutorialStep=String(Math.min(step+1,3));
    const head=el('div','memo-tutorial-heading');
    head.append(el('span','memo-tutorial-counter',finished?'LESSON COMPLETE':'LESSON '+(step+1)+' / 3'));
    const skip=button(finished?'閉じる':'スキップ',onDone);skip.dataset.memoTutorialSkip='';head.append(skip);root.append(head);
    const progress=el('div','memo-tutorial-progress');
    for(let i=0;i<3;i++)progress.append(el('span',i<=step?'active':''));
    progress.setAttribute('aria-hidden','true');root.append(progress);
    if(finished){
      const mark=el('div','memo-tutorial-medal');mark.append(memoCardArt(13));root.append(mark);
      root.append(el('h2','','練習クリア！'),el('p','memo-tutorial-copy','最後に得点が高い方が勝ち。チャージは確実にそろえられるときに使うのがコツです。'),
        el('p','memo-tutorial-copy','練習の点数は対戦成績には入りません。'));
      const done=button('対戦メニューへ',onDone,'social-primary');done.dataset.memoTutorialDone='';root.append(done);
    }else{
      root.append(el('h2','',steps[step].title),el('p','memo-tutorial-copy',steps[step].body));
    }
    const score=el('div','memo-tutorial-score');score.append(el('span','','練習スコア'),el('strong','',practice.playerPoints+' pt'));root.append(score);
    if(step===2){
      const charge=button(practice.chargeActor==='player'?'✦ チャージ中':'✦ リンクチャージ ×1',()=>{if(practice.charge('player'))draw();},'memo-charge');
      charge.dataset.memoTutorialCharge='';charge.disabled=!practice.canCharge('player');
      if(practice.chargeActor==='player')charge.dataset.charged='true';
      root.append(charge);
    }
    const target=finished||step===2&&!practice.chargeActor?undefined:pairs[step][practice.firstCard===undefined?0:1];
    const board=el('div','puzzle-board memo-tutorial-board');
    for(const index of positions){
      const visible=practice.visible(index),owner=practice.owner(index);
      const tile=button('',()=>{if(index===target&&practice.flip(index,'player'))draw();},'puzzle-tile'+(visible?' revealed':'')+(owner?' matched player':'')+(visible&&practice.tiles[index]===0?' gold':'')+(index===target?' memo-tutorial-target':''));
      tile.dataset.memoTutorialTile=String(index);tile.disabled=index!==target;
      tile.append(memoCardArt(visible?practice.tiles[index]:undefined));
      tile.setAttribute('aria-label',visible?memoCardName(practice.tiles[index]):'練習カード '+(positions.indexOf(index)+1));
      board.append(tile);
    }
    root.append(board);
    if(practice.feedback){
      const feedback=el('p','memo-tutorial-reward',practice.feedback.text);feedback.setAttribute('role','status');root.append(feedback);
    }
    if(keepFocus)root.querySelector<HTMLButtonElement>(finished?'[data-memo-tutorial-done]':'[data-memo-tutorial-charge]:enabled, .memo-tutorial-target')?.focus({preventScroll:true});
  };
  draw();return root;
}
