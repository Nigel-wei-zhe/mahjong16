// 教練 (practice tables only): what a steady player would do with this seat's own two cards, the board and the public hand — the same inputs
// the computers get (ai.mjs decide), never another seat's cards. advise() = one line before the player acts; judge() = one line after, only
// when the choice was clearly off. Lessons open one at a time: 1 起手牌與位置 (every decision before the flop), 2 底池賠率 (facing a bet).
// No DOM here; game.mjs draws the card. Text is plain (the caller escapes names before passing them in).
import {legal,classOf,startName} from './engine.mjs';
import {decide,profileFor,equity,callPrice,preEq,K} from './ai.mjs';
import {PCT} from './tables.mjs';
export const LESSONS=[null,{t:'起手牌與位置',open:''},{t:'底池賠率',open:'第 2 課開放：底池賠率。跟注前先比「要付多少」和「贏的機會」。'}];
export const LAST=2;
const P=profileFor({agg:1,risk:1,pat:1,bluff:0,whim:0});   // steady: no whims, few bluffs — the most frequent move is the advice
const mk=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const pc=x=>Math.max(1,Math.min(99,Math.round(x*100)));
export function posName(h,s){return s===h.bbS?'大盲':s===h.sbS?(h.sbS===h.btn?'鈕位':'小盲'):s===h.btn?'鈕位':'槍口位'}
// v = {seat, hole, h, notes, lesson, who(seat) → name, fmt(n) → chips text}
// → {kind, votes, N, top, amt, say (the advice, said first), alt, why (the reason; ⟦…⟧ = keep on one line), …}
const CN=['零','一','兩','三'];
export function advise(v){
 const {seat:s,hole,h,notes,lesson=1,who,fmt}=v,L=legal(h,s);if(!L)return null;
 const pre=h.street===0,kind=pre?'pre':L.call?'odds':'';if(!kind||(kind==='odds'&&lesson<2))return null;
 // the advice: the move the steady profile makes most often here (fixed seed: the same spot always gets the same advice)
 const N=pre?40:12,rng=mk(977+h.n*131+hole[0]*53+hole[1]),votes={fold:0,check:0,call:0,raise:0},amts=[];
 for(let i=0;i<N;i++){const m=decide({seat:s,hole,h,notes},P,rng,pre?40:150);if(!m)return null;votes[m.a]++;if(m.a==='raise')amts.push(m.amt)}
 const order=Object.keys(votes).sort((a,b)=>votes[b]-votes[a]),top=order[0],alt=votes[order[1]]/N>=.3?order[1]:'';
 amts.sort((a,b)=>a-b);const amt=amts.length?amts[amts.length>>1]:0;
 const verb=a=>a==='fold'?'棄牌':a==='check'?'過牌':a==='call'?'跟注':h.cur>0?'加注':'下注';
 const say=top==='raise'?(amt>=L.maxTo?'全下':`${verb(top)}到 ${fmt(amt)}`):top==='call'&&L.toCall>=h.stack[s]?'跟注全下':verb(top);
 const pot=h.tot.reduce((a,b)=>a+b,0),need=L.call?callPrice(h,s,L.toCall):0;
 const o={kind,votes,N,top,amt,need,e:null,pos:posName(h,s),hand:'',x:0,T:0,first:false,say,alt:alt?verb(alt):'',why:''};
 if(!pre){const e=equity(h,s,hole,h.board,notes,400,mk(31+h.n*17+hole[0]));o.e=e;
  o.why=`花 ⟦${fmt(L.toCall)}⟧ 搏 ⟦${fmt(pot)}⟧，⟦勝率過 ${pc(need)}%⟧ 就划算。⟦你的勝率約 ${pc(e)}%⟧。`;return o}
 const k=classOf(hole[0],hole[1]),x=pc(PCT[k]),hand=startName(hole[0],hole[1]);o.hand=hand;o.x=x;
 const live=[0,1,2,3].filter(q=>h.inH[q]&&!h.fold[q]),behind=live.filter(q=>q!==s&&!h.allin[q]&&!h.acted[q]).length;
 const eff=Math.min(L.maxTo,Math.max(...live.filter(q=>q!==s).map(q=>h.bet[q]+h.stack[q])))/h.bb,limpers=h.log.filter(e=>e.st===0&&e.a==='call').length;
 const mine=`你這手（${hand}）⟦排在 ${x}%⟧`,fit=top==='fold'?'，太後面':top==='check'?'':top==='raise'?'，夠強':'，可以玩';
 if(h.raises===0){
  if(eff<=12)o.why=`籌碼不到 12 個大盲，只剩全下或棄牌兩條路。${mine}${fit}。`;
  else if(!L.call)o.why=`沒人加注，不用錢就能看翻牌。${mine}。`;
  else if(limpers)o.why=`前面有人只跟注、沒加注，牌多半不強。${mine}${fit}。`;
  else{const hu=h.sbS===h.btn,T=pc((hu?K.owHU:K.ow[Math.min(3,behind)])*P.wide);o.T=T;o.first=true;
   const where=hu?`單挑時你在鈕位，⟦最強的 ${T}%⟧ 都能加注`:s===h.btn?`你在鈕位，翻牌後最後行動：可以玩到⟦最強的 ${T}%⟧`:s===h.sbS?`你在小盲，之後每一輪都先行動：建議玩⟦最強的 ${T}%⟧`:`你第一個行動（槍口位），後面還有${CN[behind]||behind}家：建議只玩⟦最強的 ${T}%⟧`;
   o.why=`${where}。${mine}${fit}${top==='raise'?'，第一個進場就加注':''}。`;o.seat=hu||s===h.btn?'鈕位':s===h.sbS?'小盲':'第一個行動'}
  return o}
 const vl=h.aggr,vp=posName(h,vl),e=preEq(h,s,hole,notes);o.e=e;
 const read=h.allin[vl]?'全下':h.raises>=2?'再加注，牌通常很強':vl===h.btn||vl===h.sbS?`在${vp}加注，這個位置加注的牌比較寬`:`在${vp}加注，這個位置加注的牌通常比較強`;
 o.why=`${who(vl)}${read}。`+(lesson>=2&&e!=null?`⟦勝率過 ${pc(need)}%⟧ 就划算，⟦你的勝率約 ${pc(e)}%⟧。`:mine+fit+'。');return o}
// After the player's move: null = nothing to say; {ok} = counts for the lesson; head + text only for a clear mistake (head names the move).
export function judge(o,a){
 if(!o)return null;const sh=o.votes[a]/o.N,fine={ok:1,head:'',text:''};if(sh>.15)return fine;const top=o.top,r={ok:0,head:'',text:''},did=a==='raise'?'加注':'跟';
 if(o.kind==='pre'){
  if(a==='fold'){r.head='這手棄掉可惜';r.text=`你這手（${o.hand}）⟦排在 ${o.x}%⟧，在${o.pos}夠強，可以${top==='raise'?'加注':top==='call'?'跟注':'過牌'}。`}
  else if(a==='call'&&top==='raise'&&o.first){r.head='這手不該只跟注';r.text='第一個進場時加注比較好：對手可能直接棄牌，你就先拿下盲注。'}
  else if(top==='fold'){r.head=`這手不該${did}`;r.text=o.first?`${o.seat}只玩⟦最強的 ${o.T}%⟧，你這手⟦排在 ${o.x}%⟧。`:`對方加注代表牌強，你這手⟦排在 ${o.x}%⟧，不夠。`}
  else return fine;
  return r}
 const e=o.e,need=o.need;
 if(a==='fold'&&e>=need+.1){r.head='這手棄掉可惜';r.text=`⟦勝率過 ${pc(need)}%⟧ 就划算，⟦你的勝率約 ${pc(e)}%⟧。`}
 else if(a==='call'&&top==='fold'&&e<=need-.08){r.head='這手不該跟';r.text=`⟦勝率要過 ${pc(need)}%⟧ 才划算，⟦你的勝率只有約 ${pc(e)}%⟧。`}
 else if(a==='raise'&&top==='fold'){r.head='這手不該加注';r.text=`⟦你的勝率只有約 ${pc(e)}%⟧。`}
 else return fine;
 return r}
/* ---------- progress (this browser only): {on, l: lesson, r: the last results of the current lesson (1 ok / 0 off), n: its decisions} ---------- */
export const NEED={n:25,last:20,ok:16};
export function load(){try{const s=JSON.parse(localStorage.getItem('hdCoach')||'null');if(s&&typeof s==='object')return {on:s.on?1:0,l:Math.max(1,Math.min(LAST,+s.l||1)),r:Array.isArray(s.r)?s.r.slice(-NEED.last).map(x=>x?1:0):[],n:+s.n||0}}catch{}return {on:0,l:1,r:[],n:0}}
export function save(s){try{localStorage.setItem('hdCoach',JSON.stringify(s))}catch{}}
// count a judged decision of the current lesson's kind; true = the next lesson just opened
export function record(s,kind,ok){if((kind==='pre'?1:2)!==s.l)return false;s.n++;s.r.push(ok?1:0);if(s.r.length>NEED.last)s.r.shift();
 if(s.l<LAST&&s.n>=NEED.n&&s.r.length>=NEED.last&&s.r.reduce((a,b)=>a+b,0)>=NEED.ok){s.l++;s.n=0;s.r=[];return true}return false}
