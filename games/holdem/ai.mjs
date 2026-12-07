// 德州撲克 AI. Sees only: its own hole cards, the board, the public hand object (bets, stacks, the action log) and the host's notes on each
// opponent this match (how often they enter the pot, raise, fold to a bet, bet after the flop, go all in). Never the deck or other hole cards.
// Before the flop: tables.mjs (push/fold ≤ 12 big blinds, equity vs a range otherwise), mixed with probability ramps, not hard cut-offs.
// After the flop: Monte Carlo equity vs each opponent's estimated range (seeded rng → reproducible), bet sizes from the board and the street
// (the same size for value and bluffs), bluffs scaled by how often the table folds, a floor of defence against bets.
import {score,classOf,legal} from './engine.mjs';
import {PCT,EQR,BUCKETS,PF} from './tables.mjs';
const S4=[0,1,2,3];
// Post-flop knobs (tuned with simulate.mjs against the 算牌機器人 and the break-test bots; docs/holdem-oddsbot.md). Sizes are pot fractions
// [low, high] (one random size per spot); vt* = equity vs the estimated range needed to bet for value, by 1 / 2 / 3 opponents.
export const K={szD:[.33,.5],szW:[.6,.75],szT:[.33,.5],szWT:[.7,.9],szR:[.55,.9],vt:[.5,.58,.64],vtT:[.55,.62,.68],vtR:[.6,.64,.7],
 slow:.22,semi:.32,air:.17,airR:.3,rb:.6,mw:[1,.45,.2],semiR:.1,rivM:.04,floorK:.78,floor:[.05,.15],bk:.5,
 wide:[1.1,.95,.8],margin:[.03,.01,-.015],pfc:.05,
 // position (docs/holdem-position.md). Before the flop: ow = first-in raising range by seats still to act (small blind, button, under the
 // gun), owHU heads-up on the button; or / orHU = how wide a first raise from under the gun / the button / the small blind (heads-up) is read;
 // sbC = extra equity the small blind needs to just call a raise (it plays the rest of the hand first to act).
 // After the flop: ipV / ipBet = thinner and more frequent value bets when checked to in position, ipB = more stabs there; donkV / donkR / donkB =
 // how much of its value (flop-turn / river) and bluff betting is left when the last street's bettor acts after it (it checks to the raiser and
 // check-raises or calls instead), xr = more raising after such a check; cb = more continuation bets on dry flops; ipM = equity a call needs
 // less (in position) or more (out of position), behM = more per seat still to act after the call; chkA / chkB = how much of the strong hands
 // stay in a range that checked when it had the lead or closed the action / otherwise; evG = a bluff must earn this much more than checking.
 ow:[0,.42,.4,.24],owHU:.66,or:[.2,.32,.36],orHU:.5,sbC:.04,ipV:.03,ipBet:.12,ipB:1.4,donkV:.4,donkR:.75,donkB:.25,xr:.25,cb:1.3,ipM:.02,behM:.03,chkA:.65,chkB:.85,evG:1};
// Order of action after the flop: 0 acts first … 3 = the button, last.
const ordOf=(h,o)=>(o-h.btn+3)%4;
const leadOf=(h,st)=>{let l=-1;for(const e of h.log)if(e.st===st-1&&e.a==='raise')l=e.s;return l};   // who bet or raised last on the street before st
// Character → play. agg: raise rather than call; risk: how light it calls and shoves; pat: how tight it starts; bluff: how often it bluffs;
// whim: chance of an off move, bounded (never folds a strong hand, never calls an all-in with a weak one).
export function profileFor(t={}){const agg=t.agg??1,risk=t.risk??1,pat=t.pat??1,bluff=t.bluff??1,whim=t.whim??0;
 return {agg,risk,pat,bluff,whim,wide:K.wide[pat],raiseP:[.3,.5,.72][agg],margin:K.margin[risk],shove:[.9,1,1.12][risk],bluffM:[.55,1,1.45][bluff],dev:[0,.035,.08][whim],
  st:whim>=2?'隨性':pat>=2&&agg>=1?'緊兇':pat>=2?'穩守':agg>=2&&risk>=2?'狂攻':agg>=2?'鬆兇':bluff>=2?'愛詐唬':'均衡'}}
/* ---------- the host's notes on each seat (host-only, never sent) ---------- */
// sb / sw: showdowns this seat reached after betting or raising after the flop, and how many of those hands were nothing (no pair with a
// hole card): from the cards shown at showdown, which everyone sees. `holes` is read only for seats in h.res.show.
export function newNotes(){return S4.map(()=>({h:0,vp:0,pf:0,fb:0,ff:0,ag:0,pa:0,ai:0,sb:0,sw:0}))}
export function noteHand(notes,h,holes){
 for(const s of S4){if(!h.inH[s])continue;const n=notes[s],L=h.log.filter(e=>e.s===s&&e.a!=='sb'&&e.a!=='bb');n.h++;
  if(L.some(e=>e.st===0&&(e.a==='call'||e.a==='raise')))n.vp++;if(L.some(e=>e.st===0&&e.a==='raise'))n.pf++;if(L.some(e=>e.ai&&e.a!=='fold'))n.ai++;
  for(const e of L){if(e.ow){n.fb++;if(e.a==='fold')n.ff++}if(e.st>0){n.pa++;if(e.a==='raise')n.ag++}}
  const shown=h.res&&!h.res.fold&&h.res.show.includes(s)&&!h.fold[s]&&holes&&holes[s]&&h.board.length===5;
  if(shown&&L.some(e=>e.st>0&&e.a==='raise')){n.sb=(n.sb||0)+1;const b=h.board;if(madeClass(score([...holes[s],...b]),score(b),b,holes[s])===0)n.sw=(n.sw||0)+1}}}
// rates with a light prior, so a few hands already move them. bl = share of the shown post-flop bets that were nothing.
export function rates(n){n=n||{h:0,vp:0,pf:0,fb:0,ff:0,ag:0,pa:0,ai:0};
 return {vpip:(n.vp+.3*6)/(n.h+6),pfr:(n.pf+.18*6)/(n.h+6),ftb:(n.ff+.45*5)/(n.fb+5),af:(n.ag+.35*5)/(n.pa+5),air:(n.ai+.04*6)/(n.h+6),bl:((n.sw||0)+.25*3)/((n.sb||0)+3),sb:n.sb||0}}
/* ---------- preflop helpers ---------- */
const ramp=(p,x)=>p<=x?1:Math.max(0,1-(p-x)/(.25*x+.04));
function eqVs(k,x){const e=EQR[k];x=Math.max(BUCKETS[0],Math.min(1,x));for(let i=1;i<BUCKETS.length;i++)if(x<=BUCKETS[i]){const t=(x-BUCKETS[i-1])/(BUCKETS[i]-BUCKETS[i-1]);return e[i-1]+(e[i]-e[i-1])*t}return e[e.length-1]}
const STK=Object.keys(PF).map(Number).sort((a,b)=>a-b);
const pfAt=S=>{let k=STK[0];for(const x of STK)if(x<=S)k=x;return PF[k]};
const digit=(str,k)=>{const d=+str[k];return d>=9?1:d/10};
// How wide an opponent's range looks after its preflop actions this hand (top fraction of hands), widened by what it has shown this match.
function preRange(h,o,notes){
 const r=rates(notes&&notes[o]),L=h.log.filter(e=>e.st===0&&e.s===o&&e.a!=='sb'&&e.a!=='bb');if(!L.length)return 1;
 const last=L[L.length-1];
 if(last.a==='raise'){
  const before=h.log.slice(0,h.log.indexOf(last)).filter(e=>e.st===0&&e.a==='raise').length,stack=(h.start[o])/h.bb;
  if(last.ai){const base=stack<=15?pfAt(stack).pp*.7:.05;return Math.min(1,Math.max(base,r.air*1.3,r.pfr>.5?r.pfr*.9:0))}
  const limped=h.log.slice(0,h.log.indexOf(last)).some(e=>e.st===0&&e.a==='call');
  const open=limped?.16:h.sbS===h.btn?K.orHU:o===h.btn?K.or[1]:o===h.sbS?K.or[2]:o===h.bbS?.14:K.or[0];   // a first raise is wider from late position
  return Math.min(1,Math.max([open,.07,.03][Math.min(2,before)],r.pfr*[1.2,.45,.25][Math.min(2,before)]))}
 if(last.a==='call'){const facedRaise=h.log.slice(0,h.log.indexOf(last)).some(e=>e.st===0&&e.a==='raise');return Math.min(1,Math.max(facedRaise?.25:.5,r.vpip*(facedRaise?.8:1)))}
 return 1}
// Equity before the flop against the last raiser's estimated range (what decide() compares with the price of a call); null = nobody raised.
export function preEq(h,s,hole,notes){const vill=h.aggr;if(vill<0)return null;let e=eqVs(classOf(hole[0],hole[1]),preRange(h,vill,notes));
 const i0=h.log.findIndex(z=>z.st===0&&z.a==='raise'&&z.s===vill),callers=h.log.filter((z,i)=>z.st===0&&z.a==='call'&&i>i0).length;return callers>0?Math.pow(e,1+.55*callers):e}
/* ---------- board reading ---------- */
export function draws(hole,board){
 if(board.length>=5||board.length<3)return 0;const all=[...hole,...board];let fd=0,sd=0;
 for(let s=0;s<4;s++){const n=all.filter(c=>(c&3)===s).length;if(n===4&&hole.some(c=>(c&3)===s))fd=1}
 let m=0;for(const c of all)m|=1<<(c>>2);const w=(m<<1)|((m>>12)&1);let hm=0;for(const c of hole)hm|=1<<((c>>2)+1);if(hole.some(c=>c>>2===12))hm|=1;
 for(let t=0;t<=9;t++){const win=(w>>t)&31;if(((win&0b01111)===0b01111&&t+4<=13||(win&0b11110)===0b11110)&&(hm>>t&31)){let bits=0,x=win;while(x){bits+=x&1;x>>=1}if(bits===4)sd=1}}
 return fd*2+sd}
function wet(board){if(board.length<3)return 0;const su=[0,0,0,0];for(const c of board)su[c&3]++;const rs=[...new Set(board.map(c=>c>>2))].sort((a,b)=>a-b);
 let conn=0;for(let i=0;i+2<rs.length;i++)if(rs[i+2]-rs[i]<=4)conn=1;return Math.max(...su)>=2&&board.length<5||Math.max(...su)>=3||conn?1:0}
// made-hand class of a holding on this board: 2 strong (two pair+ using a hole card, top pair, overpair), 1 middling pair, 0 nothing
function madeClass(sc,boardSc,board,hole){const c=sc>>20,bc=boardSc>>20;if(c>=2&&c>bc)return 2;if(c===1&&bc===0){const pr=(sc>>16)&15,top=Math.max(...board.map(x=>x>>2));return pr>=top?2:1}if(c>=2)return 1;return 0}
/* ---------- Monte Carlo equity ---------- */
const BUF=new Int32Array(7),OB=new Int32Array(7),USED=new Uint8Array(52);
function rangeLists(h,seat,hole,board,notes){
 const dead=new Set([...hole,...board]),opp=S4.filter(o=>o!==seat&&h.inH[o]&&!h.fold[o]),boardSc=board.length?score(board):0;
 const combos=[];for(let a=0;a<52;a++){if(dead.has(a))continue;for(let b=a+1;b<52;b++){if(dead.has(b))continue;const k=classOf(a,b);let mc=0,dr=0;
  if(board.length){mc=madeClass(score([a,b,...board]),boardSc,board,[a,b]);dr=draws([a,b],board)}combos.push([a,b,PCT[k],mc,dr])}}
 return opp.map(o=>{const x=preRange(h,o,notes),r=rates(notes&&notes[o]),post=h.log.filter(e=>e.s===o&&e.st>0),bets=Math.min(2,post.filter(e=>e.a==='raise').length),calls=post.filter(e=>e.a==='call').length;
  const bkAf=Math.max(.12,Math.min(.9,r.af*K.bk)),bkSd=Math.max(.06,Math.min(.9,r.bl/(1.6*(1-r.bl)))),wS=r.sb/(r.sb+3),bluffKeep=bkAf*(1-wS)+bkSd*wS,weakCall=Math.max(.2,Math.min(1,1.25-r.ftb*1.6));
  // streets this seat only checked: fewer strong hands, most of all when it had the lead (no continuation bet) or checked last (it closed the street)
  let ck=1;for(let st=1;st<=h.street;st++){const E=h.log.filter(e=>e.st===st);if(!E.some(e=>e.s===o&&e.a==='check')||E.some(e=>e.s===o&&(e.a==='call'||e.a==='raise')))continue;
   ck*=leadOf(h,st)===o||(st<h.street&&E[E.length-1].s===o)?K.chkA:K.chkB}
  const cum=new Float64Array(combos.length);let acc=0;
  for(let i=0;i<combos.length;i++){const c=combos[i];let w=ramp(c[2],x);
   if(w>0&&board.length){for(let b=0;b<bets;b++)w*=c[3]===2?1:c[4]?.65:c[3]===1?.45:bluffKeep;if(calls&&c[3]===0&&!c[4])w*=weakCall;if(c[3]===2)w*=ck}
   acc+=w;cum[i]=acc}
  return {combos,cum,acc}})}
function pick(L,rng){if(L.acc<=0)return -1;const t=rng()*L.acc;let lo=0,hi=L.cum.length-1;while(lo<hi){const m=(lo+hi)>>1;if(L.cum[m]<t)lo=m+1;else hi=m}return lo}
export function equity(h,seat,hole,board,notes,iters=500,rng=Math.random){
 const lists=rangeLists(h,seat,hole,board,notes);if(!lists.length)return 1;let eq=0,n=0;const pickd=[];
 for(let it=0;it<iters;it++){USED.fill(0);for(const c of hole)USED[c]=1;for(const c of board)USED[c]=1;pickd.length=0;let ok=true;
  for(const L of lists){let got=-1;for(let t=0;t<8;t++){const i=pick(L,rng);if(i<0)break;const c=L.combos[i];if(!USED[c[0]]&&!USED[c[1]]){got=i;USED[c[0]]=USED[c[1]]=1;pickd.push(c);break}}if(got<0){ok=false;break}}
  if(!ok)continue;
  let k=0;for(const c of board)BUF[2+k++]=c;while(k<5){const c=rng()*52|0;if(USED[c])continue;USED[c]=1;BUF[2+k++]=c}
  BUF[0]=hole[0];BUF[1]=hole[1];const me=score(BUF,7);let best=0,ties=0;
  for(const c of pickd){OB[0]=c[0];OB[1]=c[1];for(let j=2;j<7;j++)OB[j]=BUF[j];const s=score(OB,7);if(s>best){best=s;ties=0}else if(s===best)ties++}
  eq+=me>best?1:me===best?1/(ties+2):0;n++}
 return n?eq/n:.5}
/* ---------- the decision ---------- */
const R=(x,step)=>Math.max(step,Math.round(x/step)*step);
// The price of a call: what it costs over the pot this seat can actually win. Chips an opponent bet beyond this seat's stack go back to him
// (or into a side pot it can't win), so they are not part of the prize — an all-in for 800 and one for 3,200 cost a 800 stack the same.
export function callPrice(h,s,cost){const fin=h.tot[s]+cost;let pot=fin;for(const o of S4)if(o!==s)pot+=Math.min(h.tot[o],fin);return cost/Math.max(1,pot)}
// River, and no two cards can beat this hand: it can't lose (at worst a split), so it never folds.
export function cantLose(hole,board){if(board.length<5)return false;const me=score([...hole,...board]),dead=new Set([...hole,...board]);
 for(let a=0;a<52;a++){if(dead.has(a))continue;for(let b=a+1;b<52;b++){if(dead.has(b))continue;if(score([a,b,...board])>me)return false}}return true}
// v = {seat, hole, h, notes}; returns {a, amt}
export function decide(v,P=profileFor(),rng=Math.random,iters=500){
 const {seat:s,hole,h}=v,notes=v.notes,L=legal(h,s);if(!L)return null;
 const live=S4.filter(o=>h.inH[o]&&!h.fold[o]),opp=live.filter(o=>o!==s),pot=h.tot.reduce((a,b)=>a+b,0),owe=L.toCall,bb=h.bb;
 const myTo=L.maxTo,eff=Math.min(myTo,Math.max(...opp.map(o=>h.bet[o]+h.stack[o])))/bb;
 const eqHolder={e:null};
 // whim, then make sure the move is legal (a raise that the rules do not allow becomes a call / check)
 const out=x=>{x=finish(x,v,P,rng,L,eqHolder);if(x&&x.a==='fold'&&L.call&&h.street===3&&cantLose(hole,h.board))x={a:'call'};if(x.a==='raise'){if(!L.canRaise)return L.call?{a:'call'}:{a:'check'};x.amt=Math.max(L.minTo,Math.min(L.maxTo,Math.round(x.amt)))}
  if(x.a==='check'&&!L.check)return {a:'fold'};if(x.a==='call'&&!L.call)return {a:'check'};return x};
 const raiseTo=t=>{t=Math.round(t);if(t>=L.maxTo*.62||t>=L.maxTo)return {a:'raise',amt:L.maxTo};return {a:'raise',amt:Math.max(L.minTo,Math.min(L.maxTo,t))}};
 const passive=()=>L.check?{a:'check'}:{a:'fold'};
 const callOr=ok=>ok?(L.call?{a:'call'}:{a:'check'}):passive();
 if(h.street===0){
  const k=classOf(hole[0],hole[1]),pct=PCT[k],behind=S4.filter(o=>o!==s&&live.includes(o)&&!h.allin[o]&&!h.acted[o]).length;
  const raises=h.raises,limpers=h.log.filter(e=>e.st===0&&e.a==='call').length;
  const vill=h.aggr>=0?h.aggr:-1,x=vill>=0?preRange(h,vill,notes):1;
  const facingAllin=vill>=0&&h.allin[vill]&&owe>0;
  const need=callPrice(h,s,owe),callers=h.log.filter(e=>e.st===0&&e.a==='call'&&h.log.indexOf(e)>h.log.findIndex(z=>z.st===0&&z.a==='raise'&&z.s===vill)).length;
  const eqx=()=>{let e=eqVs(k,x);if(callers>0&&raises>0)e=Math.pow(e,1+.55*callers);eqHolder.e=e;return e};
  // short: shove or fold
  if(eff<=12||(facingAllin&&owe>=h.stack[s])||(raises>0&&owe>=h.stack[s]*.45)){
   if(raises===0){
    if(owe===0&&behind===0){eqHolder.e=1-pct;return out(rng()<ramp(pct,pfAt(eff).pp*.35*P.shove)?{a:'raise',amt:L.maxTo}:{a:'check'})}
    const t=pfAt(Math.max(1,eff));let f;
    if(behind<=1){f=digit(t.push,k);const alt=ramp(pct,t.pp*P.shove);f=P.shove>1?Math.max(f,alt):P.shove<1?Math.min(f,alt):f}
    else f=ramp(pct,t.pp*[1,1,.62,.45][Math.min(3,behind)]*P.shove);
    if(limpers)f=Math.max(f,ramp(pct,t.pp*.5));
    eqHolder.e=1-pct;return out(rng()<f?{a:'raise',amt:L.maxTo}:passive())}
   // heads-up, the small blind shoves first in, the big blind answers: the computed call chart for this depth is the base, moved a bounded
   // amount by the character (risk) and, once there are a few hands of notes, by how often this opponent has been going all in
   if(live.length===2&&raises===1&&vill===h.sbS&&s===h.bbS&&h.allin[vill]&&h.log.filter(e=>e.st===0&&e.a!=='sb'&&e.a!=='bb').length===1){
    const depth=Math.max(1,Math.min(h.start[s],h.start[vill])/bb),t=pfAt(depth),n=notes&&notes[vill];let f=digit(t.call,k);
    const alt=ramp(pct,t.cp*P.shove);f=P.shove>1?Math.max(f,alt):P.shove<1?Math.min(f,alt):f;
    if(n&&n.h>=8){const air=rates(n).air;if(air>.12)f=Math.max(f,ramp(pct,Math.min(.85,t.cp*(1+(air-.12)*2))))}
    eqHolder.e=1-pct;return out(rng()<f?{a:'call'}:passive())}
   const e=eqx(),thr=need+P.margin+.02*behind;
   return out(e>=thr?(L.canRaise&&owe<h.stack[s]?{a:'raise',amt:L.maxTo}:{a:'call'}):passive())}
  // deeper
  if(raises===0){
   const vpips=S4.filter(o=>o!==s&&live.includes(o)&&!h.acted[o]).map(o=>rates(notes&&notes[o]).vpip),avgV=vpips.length?vpips.reduce((a,b)=>a+b)/vpips.length:.3;
   const widen=Math.max(.7,Math.min(1.45,1+(.3-avgV)*1.1));eqHolder.e=1-pct;
   if(owe===0){   // big blind, limped to it
    eqHolder.size=()=>raiseTo(bb*(3+limpers)).amt;
    return out(rng()<ramp(pct,.12*P.wide)*P.raiseP*1.4?raiseTo(bb*(3+limpers)):{a:'check'})}
   if(limpers){if(rng()<ramp(pct,.16*P.wide))return out(raiseTo(bb*(3.5+limpers)));return out(rng()<ramp(pct,.4*P.wide)*.5&&owe<=bb?{a:'call'}:passive())}
   const hu=h.sbS===h.btn,ow=(hu?K.owHU:K.ow[Math.min(3,behind)])*P.wide*widen;   // by position: tight under the gun, wide on the button
   if(rng()<ramp(pct,ow))return out(raiseTo(bb*(s===h.sbS&&!hu?3:2.5)));
   if(s===h.sbS&&rng()<ramp(pct,.6)*(P.agg===0?.5:.3))return out({a:'call'});
   return out(passive())}
  const e=eqx(),inPos=vill>=0&&ordOf(h,s)>ordOf(h,vill),sbC=s===h.sbS&&h.sbS!==h.btn?K.sbC:0;   // inPos: acts after the raiser for the rest of the hand
  if(raises===1){
   const pv=rates(notes&&notes[vill]);
   if(pct<=x*.3&&rng()<.85)return out(raiseTo(h.cur*(inPos?3:3.8)));
   if(pct>x&&pct<=x*1.6+.03&&rng()<.12*P.bluffM*Math.min(2.5,pv.ftb/.45))return out(raiseTo(h.cur*(inPos?3:3.8)));
   const impl=(eff>40&&((k/13|0)===k%13||((k/13|0)>k%13&&(k/13|0)-k%13<=2)))?.05:0;
   return out(callOr(e>=need+P.margin+K.pfc-(inPos?.03:0)+sbC-impl+.02*behind))}
  if(raises===2){
   if(pct<=Math.max(.012,x*.35))return out(raiseTo(h.cur*2.3));
   return out(callOr(e>=need+P.margin-.02+.02*behind&&eff>25))}
  if(pct<=Math.max(.01,x*.5))return out({a:'raise',amt:L.maxTo});
  return out(callOr(e>=need+P.margin+.02*behind))}
 // after the flop
 const board=h.board,e=equity(h,s,hole,board,notes,iters,rng);eqHolder.e=e;
 const nOpp=opp.length,dr=draws(hole,board),river=h.street===3,W=wet(board),ni=Math.min(3,nOpp)-1;
 const ftbs=opp.map(o=>rates(notes&&notes[o]).ftb),foldRate=ftbs.reduce((a,b)=>a+b,0)/Math.max(1,nOpp),station=Math.min(...ftbs)<.25;
 // one size distribution per spot, for value and bluffs alike (the amount tells nothing): bigger where draws are around, so a draw has no
 // price to call (a flush draw on the turn needs about 1 in 5; a ¾-pot bet asks 3 in 10)
 const [s0,s1]=river?K.szR:W?(h.street===2?K.szWT:K.szW):(h.street===2?K.szT:K.szD),fr=s0+rng()*(s1-s0);
 const betTo=()=>raiseTo(Math.max(bb,R(pot*(fr+(P.agg-1)*.05),1)));eqHolder.size=()=>betTo().amt;
 // position: ip = last to act of those who can still bet; donk = the bettor of the street before acts after this seat; mine = this seat was it
 const act=opp.filter(o=>!h.allin[o]),ip=act.every(o=>ordOf(h,o)<ordOf(h,s)),lead=leadOf(h,h.street),donk=lead>=0&&lead!==s&&act.includes(lead)&&ordOf(h,lead)>ordOf(h,s),mine=lead===s;
 const valueThr=(river?K.vtR:h.street===2?K.vtT:K.vt)[ni]-(station?.05:0)-(ip&&L.check?K.ipV:0);
 const fq=Math.pow(Math.max(.05,foldRate)/.45,1.6);
 if(L.check){
  if(!L.canRaise)return out({a:'check'});
  if(e>=valueThr){const slow=e>.88&&!W&&!river&&rng()<K.slow;let p=.72+.1*P.agg;if(donk)p*=river?K.donkR:K.donkV;else if(ip)p=Math.min(.95,p+K.ipBet);
   return out(!slow&&rng()<p?betTo():{a:'check'})}
  let bp=0;
  if(river){   // river: bluff only with hands that cannot win a showdown, about as often as makes a call break even for this size
   if(e<K.airR){const sz=fr+(P.agg-1)*.05;bp=K.rb*sz/(1+sz)*P.bluffM*Math.min(1.6,fq)*K.mw[ni]}}
  else if(dr)bp=K.semi*P.bluffM*Math.min(2.5,fq)*K.mw[ni];
  else if(e<.3)bp=K.air*P.bluffM*Math.min(2.5,fq)*K.mw[ni];
  bp*=donk?K.donkB:ip?K.ipB:1;if(mine&&h.street===1&&!dr&&!W)bp*=K.cb;
  // the bluff as a bet: what it wins when everyone folds plus what it is worth when called, against what checking is worth. Nobody folds who
  // is all in or has most of his chips in already, a seat that has bet or called this hand folds less, and a hand with some showdown value
  // gives that up by betting — so no bluffs into a side pot, into several players without a draw, or with a hand that wins unimproved.
  if(bp>0){const sz=fr+(P.agg-1)*.05;let F=1;
   for(const o of opp){if(h.allin[o]){F=0;break}const post=h.log.filter(x=>x.s===o&&x.st>0);let f=rates(notes&&notes[o]).ftb*(.7+.6*Math.min(1,sz));
    if(post.some(x=>x.a==='raise'))f*=.6;else if(post.some(x=>x.a==='call'))f*=.8;if(h.stack[o]<=pot*.4)f*=.3;F*=Math.min(.9,f)}
   const eC=river?0:dr?(h.street===1?.3:.18):e*.5,evB=F+(1-F)*(eC*(1+2*sz)-sz),evC=e*(river?(ip?1:.75):(ip?.75:.55));
   if(evB<evC*K.evG)bp=0}
  return out(rng()<Math.min(.95,bp)?betTo():{a:'check'})}
 const need=callPrice(h,s,owe),allinCall=owe>=h.stack[s],impl=dr&&!river&&!allinCall?.05:0;
 const pot0=pot-h.bet.reduce((a,b)=>a+b,0),size=h.cur/Math.max(bb,pot0);
 // a call is worth more with position on the later streets and less without it, and less with seats still to act behind (they can raise)
 const checked=h.log.some(x=>x.st===h.street&&x.s===s&&x.a==='check'),leftB=act.filter(o=>o!==h.aggr&&!h.acted[o]).length;
 const posM=river||allinCall?0:(ip?-K.ipM:K.ipM)+K.behM*leftB;
 const thr=need+P.margin-impl+(river?K.rivM*Math.min(1.5,size):0)+posM;
 if(L.canRaise&&e>=Math.max(.74,valueThr+.16)&&rng()<Math.min(1,P.raiseP+(checked?K.xr:0)))return out(raiseTo(h.cur+(pot+owe)*.8));
 if(L.canRaise&&dr&&!river&&rng()<K.semiR*P.bluffM*Math.min(2,foldRate/.45))return out(raiseTo(h.cur+(pot+owe)*.8));
 if(e>=thr)return out({a:'call'});
 // floor of defence: some bluff-catching against bets that come often
 const bettor=h.aggr>=0?rates(notes&&notes[h.aggr]):null;
 if(!allinCall&&e>=need*K.floorK&&rng()<(bettor&&bettor.af>.5?K.floor[1]:K.floor[0]))return out({a:'call'});
 return out(passive())}
// An off move now and then (whim), bounded so it never folds a strong hand or calls off with a weak one.
function finish(x,v,P,rng,L,eh){
 if(!x)return x;if(!(P.dev>0)||rng()>=P.dev)return x;const e=eh.e??.5;
 if(x.a==='fold'&&L.call&&e>.25&&L.toCall<v.h.stack[v.seat]*.35)return {a:'call'};
 if(x.a==='call'&&e<.6&&L.toCall<v.h.stack[v.seat]*.5)return {a:'fold'};
 if(x.a==='check'&&L.canRaise&&e<.7&&eh.size)return {a:'raise',amt:eh.size()};   // the same size as any other bet here: the amount tells nothing
 if(x.a==='raise'&&x.amt===L.maxTo&&e<.5)return L.call?(L.toCall<v.h.stack[v.seat]*.3?{a:'call'}:{a:'fold'}):{a:'check'};
 return x}
