// Each character (TRAIT, same order as index.html) plays against three neutral AIs on the same fixed deals, sitting in each of the
// four seats in turn; average points per hand decide A / B / C (top three A, next three B, last two C; a tie takes the better grade). Writes stats.mjs.
// node games/big2/simulate.mjs [deals]
import {deal,classify,beats,choose,scoreHand,profileFor,whyNot} from './engine.mjs';
import {writeFileSync} from 'node:fs';
const traits=[{agg:1,risk:1,pat:2,bluff:2,whim:0},{agg:2,risk:2,pat:0,bluff:1,whim:0},{agg:1,risk:2,pat:0,bluff:1,whim:2},{agg:0,risk:0,pat:2,bluff:1,whim:0},{agg:2,risk:1,pat:0,bluff:0,whim:0},{agg:0,risk:0,pat:2,bluff:2,whim:0},{agg:0,risk:0,pat:1,bluff:0,whim:1},{agg:2,risk:2,pat:1,bluff:1,whim:0}];
const n=Number(process.argv[2]||300),SEED=20261204;
export function playHand(hands0,profiles,rng){
 const hands=hands0.map(h=>h.slice());let turn=hands.findIndex(h=>h.includes(0)),top=null,owner=-1,first=true;const out=[],bombs=[0,0,0,0];
 for(let step=0;step<400;step++){
  const cards=choose({hand:hands[turn],top:top&&top.c,first,counts:hands.map(h=>h.length),seat:turn,out},profiles[turn],rng);
  if(cards){const why=whyNot(hands[turn],cards,top&&top.c,first);if(why)throw Error('illegal AI play: '+why);
   const c=classify(cards);if(c.bomb)bombs[turn]++;hands[turn]=hands[turn].filter(x=>!cards.includes(x));out.push(...cards);top={c};owner=turn;first=false;
   if(!hands[turn].length)return{...scoreHand(hands,turn),bombs}}
  else if(!top)throw Error('passed on a free lead');
  turn=(turn+1)%4;if(turn===owner)top=null;
 }throw Error('hand did not finish')}
if(process.argv[1]&&import.meta.url.endsWith(process.argv[1].split('/').pop())){
 let seed=SEED;const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const deals=Array.from({length:n},()=>deal(rng).hands),neutral=profileFor({agg:1,risk:1,pat:1,whim:0});
 const stats=traits.map(()=>({pts:0,win:0,big:0,hands:0}));
 for(let ch=0;ch<8;ch++){seed=SEED+ch;const P=profileFor(traits[ch]);
  for(const hs of deals)for(let seat=0;seat<4;seat++){const r=playHand(hs,[0,1,2,3].map(s=>s===seat?P:neutral),rng),s=stats[ch];
   s.hands++;s.pts+=r.pts[seat];if(r.w===seat)s.win++;else if(r.p[seat].n>=8)s.big++}}
 const avg=stats.map(s=>s.pts/s.hands),order=avg.map((v,i)=>[v,i]).sort((a,b)=>b[0]-a[0]),grade=Array(8);order.forEach(([v,i])=>{const k=order.findIndex(x=>x[0].toFixed(2)===v.toFixed(2));grade[i]=k<3?'A':k<6?'B':'C'});   // equal results, equal grade
 const measured=stats.map((s,i)=>({grade:grade[i],avg:+avg[i].toFixed(2),win:+(s.win/s.hands*100).toFixed(1),big:+(s.big/s.hands*100).toFixed(1),hands:s.hands}));
 writeFileSync(new URL('./stats.mjs',import.meta.url),`// Each character vs three neutral AIs, ${n} fixed deals (seed ${SEED}) × 4 seats. avg = points per hand (1 point = 1 底); win = 先出完 %; big = 剩 8 張以上 %.\n// Reproduce: node games/big2/simulate.mjs ${n}\nexport const MEASURED=${JSON.stringify(measured)};\n`);
 console.log(measured.map((m,i)=>`${i} ${m.grade} avg ${m.avg} win ${m.win}% big ${m.big}%`).join('\n'));console.log('PASS: simulate',n*32,'hands, all plays legal');
}
