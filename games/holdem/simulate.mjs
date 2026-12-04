// node games/holdem/simulate.mjs [cash matches per character] [tourneys per character] [break-test cash hands] [break-test tourneys]
// Fixed seeds; runs on worker threads. Two things, written to stats.mjs:
// 1. Grades: each character (TRAIT, same order as index.html) vs three neutral AIs. Cash table: 20-hand matches, 100 big blinds each, the
//    hero's seat rotates; result in big blinds per 100 hands. Tourneys (淘汰賽): average finishing place. A / B / C by the average of the two ranks
//    (top three A, next three B, last two C). Also the two plain numbers the profile card shows: 入池率 (VPIP) and 攤牌勝率 (showdowns won).
// 2. Break test (破綻測試): three dumb bots — shove every hand / call everything / fold to any bet, else check — each against the three A AIs.
//    Cash: 20-hand matches (notes reset every match, like the game) for ≥ 20,000 hands; tourneys ≥ 2,000. Pass = every bot loses in both.
import {newHand,apply,legal,settleAuto,chipsAfter,levelOf,LEVELS,bustOrder,PRIZE} from './engine.mjs';
import {profileFor,decide,newNotes,noteHand} from './ai.mjs';
import {writeFileSync} from 'node:fs';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {cpus} from 'node:os';
export const TRAITS=[{agg:1,risk:1,pat:2,bluff:2,whim:0},{agg:2,risk:2,pat:0,bluff:1,whim:0},{agg:1,risk:2,pat:0,bluff:1,whim:2},{agg:0,risk:0,pat:2,bluff:1,whim:0},{agg:2,risk:1,pat:0,bluff:0,whim:0},{agg:0,risk:0,pat:2,bluff:2,whim:0},{agg:0,risk:0,pat:1,bluff:0,whim:1},{agg:2,risk:2,pat:1,bluff:1,whim:0}];
export const NEUTRAL={agg:1,risk:1,pat:1,bluff:1,whim:0};
const SEED=20261204;
export const mkRng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
// dumb bots
export const BOTS={
 shove:(s,hole,h)=>{const L=legal(h,s);return L.canRaise?{a:'raise',amt:L.maxTo}:L.call?{a:'call'}:{a:'check'}},
 station:(s,hole,h)=>{const L=legal(h,s);return L.call?{a:'call'}:{a:'check'}},
 folder:(s,hole,h)=>{const L=legal(h,s);return L.call?{a:'fold'}:{a:'check'}}};
export const aiPlayer=(trait,iters=300)=>{const P=profileFor(trait);return (s,hole,h,notes,rng)=>decide({seat:s,hole,h,notes},P,rng,iters)};
// one hand; returns the hand object (res filled)
export function playHand(chips,btn,sb,bb,players,notes,rng,track){
 const {h,holes,deck}=newHand({chips,btn,sb,bb,rng});settleAuto(h,deck,holes);
 for(let step=0;step<200&&h.phase!=='done';step++){
  if(h.phase==='bet'){const s=h.turn,m=players[s](s,holes[s],h,notes,rng);if(!m||!apply(h,s,m.a,m.amt)){if(track)track.illegal++;const L=legal(h,s);apply(h,s,L.check?'check':'fold')}}
  settleAuto(h,deck,holes)}
 if(h.phase!=='done')throw Error('hand did not finish');
 const sum=h.res.d.reduce((a,b)=>a+b,0);if(sum!==0)throw Error('non-zero hand');
 if(track)for(let s=0;s<4;s++){if(!h.inH[s])continue;const t=track.seat[s];t.hands++;
  if(h.log.some(e=>e.s===s&&e.st===0&&(e.a==='call'||e.a==='raise')))t.vpip++;
  if(h.res.show.includes(s)&&h.res.show.length>1){t.sd++;if(h.res.w.includes(s))t.sdw++}}
 noteHand(notes,h);return h}
const newTrack=()=>({illegal:0,seat:[0,1,2,3].map(()=>({hands:0,vpip:0,sd:0,sdw:0}))});
// cash: n hands, 100 bb each, an empty stack is topped back up before the next hand; returns net per seat (chips)
export function cashMatch(players,n,bb,rng,track){
 let chips=[0,1,2,3].map(()=>100*bb),btn=rng()*4|0;const net=[0,0,0,0],notes=newNotes();
 for(let i=0;i<n;i++){chips=chips.map(c=>c>0?c:100*bb);const h=playHand(chips,btn,bb/2,bb,players,notes,rng,track);for(let s=0;s<4;s++)net[s]+=h.res.d[s];chips=chipsAfter(h);btn=(btn+1)%4}
 return net}
// tourney: 1000 chips, blinds by level; returns places (1..4) and hands played
export function sngMatch(players,rng,track){
 let chips=[1000,1000,1000,1000],place=[0,0,0,0],btn=rng()*4|0,hand=0;const notes=newNotes();
 while(place.filter(x=>!x).length>1&&hand<2000){const [sb,bb]=LEVELS[levelOf(hand)];
  while(chips[btn]<=0)btn=(btn+1)%4;
  const h=playHand(chips,btn,sb,bb,players,notes,rng,track),after=chipsAfter(h);place=bustOrder(chips,after,place);chips=after;hand++;
  if(chips.reduce((a,b)=>a+b,0)!==4000)throw Error('chips leak');btn=(btn+1)%4}
 return {place,hand}}
function job(d){
 const rng=mkRng(d.seed),track=newTrack();
 const mk=w=>w.bot?BOTS[w.bot]:aiPlayer(w.trait,d.iters);
 const out={cash:0,cashHands:0,place:0,prize:0,tour:0,track:null,hands:0};
 for(let m=0;m<d.cash;m++){const seat=(d.offset+m)%4,players=[0,1,2,3].map(s=>mk(s===seat?d.hero:d.others[(s-seat+3)%4%d.others.length]));
  const t=newTrack(),net=cashMatch(players,20,20,rng,t);out.cash+=net[seat]/20;out.cashHands+=20;merge(track,t,seat)}
 for(let m=0;m<d.sng;m++){const seat=(d.offset+m)%4,players=[0,1,2,3].map(s=>mk(s===seat?d.hero:d.others[(s-seat+3)%4%d.others.length]));
  const t=newTrack(),r=sngMatch(players,rng,t);out.place+=r.place[seat];out.prize+=PRIZE(1)[r.place[seat]];out.tour++;out.hands+=r.hand;merge(track,t,seat)}
 out.track=track;return out}
function merge(T,t,seat){T.illegal+=t.illegal;const a=T.seat[0],b=t.seat[seat];a.hands+=b.hands;a.vpip+=b.vpip;a.sd+=b.sd;a.sdw+=b.sdw}
if(!isMainThread){parentPort.postMessage(job(workerData));}
else if(process.argv[1]&&import.meta.url.endsWith(process.argv[1].split('/').pop())){
 const [CM,TM,BH,BT]=[2000,1000,20000,2000].map((d,i)=>Number(process.argv[2+i]||d)),ITERS=300,T0=Date.now();
 const pool=Math.max(2,cpus().length-1);
 // split a request into chunks run in parallel; seeds fixed by chunk index
 async function run(spec,label){const chunks=pool*2,parts=[];
  for(let i=0;i<chunks;i++){const cash=Math.floor(spec.cash/chunks)+(i<spec.cash%chunks?1:0),sng=Math.floor(spec.sng/chunks)+(i<spec.sng%chunks?1:0);if(cash||sng)parts.push({...spec,cash,sng,seed:spec.seed+i*7919,offset:i,iters:ITERS})}
  const res=[];let q=0;await new Promise((ok,no)=>{let live=0;const go=()=>{while(live<pool&&q<parts.length){const p=parts[q++];live++;const w=new Worker(new URL(import.meta.url),{workerData:p});w.once('message',r=>{res.push(r);live--;w.terminate();if(q>=parts.length&&!live)ok();else go()});w.once('error',no)}};go()});
  const t={cash:0,cashHands:0,place:0,prize:0,tour:0,hands:0,track:newTrack()};for(const r of res){for(const k of ['cash','cashHands','place','prize','tour','hands'])t[k]+=r[k];merge(t.track,r.track,0)}
  const s=t.track.seat[0];
  const o={bb100:t.cashHands?+(t.cash/t.cashHands*100).toFixed(1):null,place:t.tour?+(t.place/t.tour).toFixed(3):null,prize:t.tour?+(t.prize/t.tour).toFixed(3):null,vpip:+(s.vpip/Math.max(1,s.hands)*100).toFixed(1),sdw:+(s.sdw/Math.max(1,s.sd)*100).toFixed(1),illegal:t.track.illegal,cashHands:t.cashHands,tours:t.tour,tourHands:t.hands};
  console.log(label,JSON.stringify(o),((Date.now()-T0)/1000).toFixed(0)+'s');return o}
 const grades=[];
 for(let c=0;c<8;c++)grades.push(await run({hero:{trait:TRAITS[c]},others:[{trait:NEUTRAL}],cash:CM,sng:TM,seed:SEED+c*101},'char '+c));
 const rank=(key,dir)=>{const o=grades.map((g,i)=>[g[key],i]).sort((a,b)=>dir*(b[0]-a[0]));const r=Array(8);o.forEach(([v,i])=>{r[i]=o.findIndex(x=>x[0]===v)});return r};
 const rc=rank('bb100',1),rp=rank('place',-1),avg=grades.map((_,i)=>(rc[i]+rp[i])/2),ord=avg.map((v,i)=>[v,i]).sort((a,b)=>a[0]-b[0]),grade=Array(8);
 ord.forEach(([v,i])=>{const k=ord.findIndex(x=>x[0]===v);grade[i]=k<3?'A':k<6?'B':'C'});
 const A=grade.map((g,i)=>g==='A'?i:-1).filter(i=>i>=0).slice(0,3);
 const brk={};
 for(const bot of ['shove','station','folder'])brk[bot]=await run({hero:{bot},others:A.map(i=>({trait:TRAITS[i]})),cash:Math.ceil(BH/20),sng:BT,seed:SEED+9000+bot.length*31},'break '+bot);
 const pass=Object.values(brk).every(b=>b.bb100<0&&b.prize<0);
 const measured=grades.map((g,i)=>({grade:grade[i],bb100:g.bb100,place:g.place,vpip:g.vpip,sdw:g.sdw}));
 writeFileSync(new URL('./stats.mjs',import.meta.url),`// node games/holdem/simulate.mjs ${CM} ${TM} ${BH} ${BT} (seed ${SEED}, ${ITERS} Monte Carlo samples per decision). See simulate.mjs for the method.
// MEASURED[character]: grade, bb100 = cash big blinds per 100 hands vs three neutral AIs, place = average tourney place, vpip = 入池率 %, sdw = 攤牌勝率 %.
export const MEASURED=${JSON.stringify(measured)};
// Break test vs the three A AIs (${A.join(', ')}): bb100 (cash, ${Math.ceil(BH/20)*20} hands) and prize = average tourney prize in entry fees (${BT} tourneys). Pass = all negative.
export const BREAK=${JSON.stringify({A,pass,...brk})};
`);
 console.log('grades',grade.join(' '),'A =',A.join(','));console.log(pass?'PASS: break test, every dumb bot loses':'FAIL: break test');
}
