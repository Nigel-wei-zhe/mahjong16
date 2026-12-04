// 德州撲克 (no-limit hold'em, four seats) rules, no DOM.
// Card id = rank*4 + suit, rank 0..12 = 2 3 4 5 6 7 8 9 10 J Q K A, suit 0..3 = ♣ ♦ ♥ ♠ (the same numbering as games/c13/cards.mjs,
// so cardFace(id) draws it directly). Seat order is the shell's: the next seat is (s+1)%4.
export const RANKS=['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
export const SUITS=['♣','♦','♥','♠'];
export const CATS=['高牌','一對','兩對','三條','順子','同花','葫蘆','鐵支','同花順'];
export const label=c=>SUITS[c&3]+RANKS[c>>2];
const S4=[0,1,2,3];

/* ---------- hand value: score(cards) for 2–7 cards, bigger is better. cat<<20 | five 4-bit ranks ---------- */
const CNT=new Int8Array(13),SM=new Int32Array(4),SC=new Int8Array(4);
// highest straight in a 13-bit rank mask (A also plays low), as the rank of its top card; -1 = none
function straightHigh(m){const w=(m<<1)|((m>>12)&1);for(let t=13;t>=4;t--)if(((w>>(t-4))&31)===31)return t-1;return -1}
function hi(m,n,sh){let v=0;for(let r=12;r>=0&&n>0;r--)if(m>>r&1){v|=r<<sh;sh-=4;n--}return v}
export function score(cards,n=cards.length){
 CNT.fill(0);SM.fill(0);SC.fill(0);let m=0;
 for(let i=0;i<n;i++){const c=cards[i],r=c>>2,s=c&3;CNT[r]++;SM[s]|=1<<r;SC[s]++;m|=1<<r}
 for(let s=0;s<4;s++)if(SC[s]>=5){const sh=straightHigh(SM[s]);return sh>=0?(8<<20|sh<<16):(5<<20|hi(SM[s],5,16))}
 let q=-1,t1=-1,t2=-1,p1=-1,p2=-1;
 for(let r=12;r>=0;r--){const k=CNT[r];if(k===4)q=r;else if(k===3){if(t1<0)t1=r;else if(t2<0)t2=r}else if(k===2){if(p1<0)p1=r;else if(p2<0)p2=r}}
 if(q>=0)return 7<<20|q<<16|hi(m&~(1<<q),1,12);
 if(t1>=0&&(t2>=0||p1>=0))return 6<<20|t1<<16|Math.max(t2,p1)<<12;
 const sh=straightHigh(m);if(sh>=0)return 4<<20|sh<<16;
 if(t1>=0)return 3<<20|t1<<16|hi(m&~(1<<t1),2,12);
 if(p2>=0)return 2<<20|p1<<16|p2<<12|hi(m&~(1<<p1)&~(1<<p2),1,8);
 if(p1>=0)return 1<<20|p1<<16|hi(m&~(1<<p1),3,12);
 return hi(m,5,16)}
export const catOf=sc=>sc>>20;
// "一對 K", "兩對 K、7", "順子到 10" … for the table and the beginner line
export function handName(sc){const c=sc>>20,r=k=>RANKS[(sc>>(16-4*k))&15];
 switch(c){case 8:return ((sc>>16)&15)===12?'皇家同花順':`同花順到 ${r(0)}`;case 7:return `鐵支 ${r(0)}`;case 6:return `葫蘆 ${r(0)} 帶 ${r(1)}`;
  case 5:return `同花 ${r(0)} 大`;case 4:return `順子到 ${r(0)}`;case 3:return `三條 ${r(0)}`;case 2:return `兩對 ${r(0)}、${r(1)}`;case 1:return `一對 ${r(0)}`;default:return `高牌 ${r(0)}`}}
// The five cards that make the score (for highlighting): the first 5-card subset that scores as high as all seven.
export function best5(cards){
 if(cards.length<=5)return cards.slice();const full=score(cards),n=cards.length,pick=[];
 const rec=(i,k)=>{if(k===5){return score(pick)===full}if(i>=n)return false;pick.push(cards[i]);if(rec(i+1,k+1))return true;pick.pop();return n-i-1>=5-k&&rec(i+1,k)};
 rec(0,0);return pick.slice()}

/* ---------- starting hands: 169 classes. index = hi*13+lo suited, lo*13+hi offsuit, r*13+r pair ---------- */
export function classOf(a,b){const ra=a>>2,rb=b>>2,h=Math.max(ra,rb),l=Math.min(ra,rb);return h===l?h*13+h:(a&3)===(b&3)?h*13+l:l*13+h}
export function className(k){const r=k/13|0,c=k%13;return r===c?RANKS[r]+RANKS[r]:r>c?RANKS[r]+RANKS[c]+'s':RANKS[c]+RANKS[r]+'o'}
export const combosOf=k=>{const r=k/13|0,c=k%13;return r===c?6:r>c?4:12};
// Beginner wording for two hole cards (before the flop)
export function startName(a,b){const ra=a>>2,rb=b>>2,h=Math.max(ra,rb),l=Math.min(ra,rb),su=(a&3)===(b&3),gap=h-l;
 if(h===l)return `口袋對子 ${RANKS[h]}`;
 if(l>=8)return su?'同花大牌':'兩張大牌';
 if(su&&(gap===1||(h===12&&l===0)))return '同花連張';
 if(su)return h===12?'同花帶 A':'同花';
 if(gap===1)return '連張';
 if(h===12)return '帶 A';
 return '雜牌'}

/* ---------- blinds ---------- */
// Two tourney paces (G.hdPace, chosen in the room settings): 0 快速 = 1,000 chips, 25/50, a level every 5 hands (the original, and what a
// save or a host without the field plays); 1 標準 = 1,500 chips, 10/20, a level every 6 hands (75 big blinds deep at the start).
export const LEVELS=[[25,50],[50,100],[75,150],[100,200],[150,300],[200,400],[300,600],[500,1000]];
export const LEVELS_STD=[[10,20],[15,30],[25,50],[40,80],[60,120],[100,200],[150,300],[250,500],[400,800],[600,1200],[1000,2000]];
export const PACES=[{lv:LEVELS,per:5,chips:1000},{lv:LEVELS_STD,per:6,chips:1500}];
export const paceOf=p=>PACES[p===1?1:0];
export const levelOf=(hand,pace)=>{const P=paceOf(pace);return Math.min(P.lv.length-1,Math.floor(hand/P.per))};
export const blindsAt=(hand,pace)=>paceOf(pace).lv[levelOf(hand,pace)];
export function shuffled(rng=Math.random){const d=Array.from({length:52},(_,i)=>i);for(let i=51;i>0;i--){const j=rng()*(i+1)|0;[d[i],d[j]]=[d[j],d[i]]}return d}

/* ---------- one hand: betting state machine ----------
   h (all public): btn sbS bbS sb bb, stack[] (behind), bet[] (this street), tot[] (this hand), fold[] allin[] inH[] (dealt in),
   street 0..3, turn, cur (bet to match), minR (smallest raise step), full (bet level of the last full raise), acted[], fullAt[] (full when the seat
   last acted: a seat may raise again only if a full raise came after its last action), facedAt[] / stepAt[] (the bet and the full-raise step when
   the seat last acted: short all-ins that add up to a full step since then reopen the betting for it, TDA rule 49), n (actions so far), log[], last[], board[], show[], phase:
   'bet' → betting · 'deal' → next street to deal · 'run' → everyone all in, deal the rest with pauses · 'show' → showdown due · 'done' → res set.
   holes[] and the deck stay outside h (the host's secret). */
const next=(h,from,ok)=>{for(let i=1;i<=4;i++){const o=(from+i)%4;if(ok(o))return o}return -1};
const canAct=(h,o)=>h.inH[o]&&!h.fold[o]&&!h.allin[o];
const liveOf=h=>S4.filter(o=>h.inH[o]&&!h.fold[o]);
function put(h,s,x){x=Math.max(0,Math.min(x,h.stack[s]));h.stack[s]-=x;h.bet[s]+=x;h.tot[s]+=x;if(h.stack[s]===0)h.allin[s]=1;return x}
export function newHand({chips,btn,sb,bb,rng=Math.random,deck}){
 const inH=chips.map(c=>c>0?1:0);if(!inH[btn])throw Error('button seat is out');
 const alive=S4.filter(s=>inH[s]);if(alive.length<2)throw Error('need two players');
 deck=deck?deck.slice():shuffled(rng);const holes=[null,null,null,null];
 for(let i=1;i<=4;i++){const s=(btn+i)%4;if(inH[s])holes[s]=[deck.pop(),deck.pop()]}
 const h={btn,sb,bb,stack:chips.slice(),bet:[0,0,0,0],tot:[0,0,0,0],fold:inH.map(x=>x?0:1),allin:[0,0,0,0],inH,street:0,turn:-1,cur:bb,minR:bb,full:bb,
  acted:[0,0,0,0],fullAt:[-1,-1,-1,-1],facedAt:[0,0,0,0],stepAt:[0,0,0,0],n:0,log:[],last:[null,null,null,null],board:[],show:[],phase:'bet',res:null,raises:0,aggr:-1,start:chips.slice(),refund:[0,0,0,0]};
 h.sbS=alive.length===2?btn:next(h,btn,o=>inH[o]);h.bbS=next(h,h.sbS,o=>inH[o]);
 h.log.push({s:h.sbS,a:'sb',amt:put(h,h.sbS,sb),st:0},{s:h.bbS,a:'bb',amt:put(h,h.bbS,bb),st:0});
 h.last[h.sbS]={a:'sb',amt:h.bet[h.sbS],ai:h.allin[h.sbS]};h.last[h.bbS]={a:'bb',amt:h.bet[h.bbS],ai:h.allin[h.bbS]};
 if(roundDone(h))endStreet(h);else h.turn=next(h,h.bbS,o=>canAct(h,o));
 return {h,holes,deck}}
// What seat s may do now (null = not its turn).
export function legal(h,s){
 if(!h||h.phase!=='bet'||h.turn!==s)return null;
 const maxTo=h.bet[s]+h.stack[s],others=S4.some(o=>o!==s&&canAct(h,o));
 // nobody else can still bet (the rest folded or all in): only what the others actually put in is owed — a short big blind all in for 35
 // costs the small blind 10 more, not a full big blind. With others still to act, the full big blind opens the pot as usual.
 const target=others?h.cur:Math.min(h.cur,Math.max(0,...S4.filter(o=>o!==s&&h.inH[o]&&!h.fold[o]).map(o=>h.bet[o])));
 const owe=Math.max(0,target-h.bet[s]);
 const reopened=h.fullAt[s]<0||h.full>h.fullAt[s]||h.cur-h.facedAt[s]>=h.stepAt[s];
 const canRaise=reopened&&others&&maxTo>h.cur;
 return {toCall:Math.min(owe,h.stack[s]),check:owe===0,call:owe>0,canRaise,minTo:Math.min(maxTo,h.cur+h.minR),maxTo}}
// Apply an action: a = fold / check / call / raise (amt = the total this street to raise to, an integer). false = refused, h untouched.
export function apply(h,s,a,amt){
 const L=legal(h,s);if(!L)return false;let paid=0;const ow=L.toCall>0?1:0,op=h.cur===0?1:0;
 if(a==='fold'){h.fold[s]=1}
 else if(a==='check'){if(!L.check)return false}
 else if(a==='call'){if(!L.call)return false;paid=put(h,s,L.toCall)}
 else if(a==='raise'){
  if(!L.canRaise||typeof amt!=='number'||!Number.isInteger(amt)||amt<=h.cur||amt>L.maxTo||(amt<L.minTo&&amt!==L.maxTo))return false;
  const inc=amt-h.cur;paid=put(h,s,amt-h.bet[s]);if(inc>=h.minR){h.minR=inc;h.full=amt}   // a short all-in does not reopen the betting
  h.cur=amt;h.raises++;h.aggr=s;for(const o of S4)if(o!==s)h.acted[o]=0}
 else return false;
 h.acted[s]=1;h.fullAt[s]=h.full;h.facedAt[s]=h.cur;h.stepAt[s]=h.minR;h.n++;
 const amtShown=a==='raise'?amt:a==='call'?h.bet[s]:0;
 h.last[s]={a,amt:amtShown,ai:h.allin[s],op:a==='raise'?op:0};h.log.push({s,a,amt:amtShown,paid,st:h.street,ai:h.allin[s],ow,op:a==='raise'?op:0});
 advance(h);return true}
function roundDone(h){
 const live=liveOf(h),act=live.filter(o=>!h.allin[o]);if(act.length===0)return true;
 // one seat left with chips: nothing to answer once it has matched the all-in bets (it may not raise into nobody)
 if(act.length===1){const o=act[0];return h.bet[o]>=Math.max(0,...live.filter(x=>x!==o).map(x=>h.bet[x]))}
 return act.every(o=>h.acted[o]&&h.bet[o]===h.cur)}
function advance(h){
 const live=liveOf(h);if(live.length===1){refund(h);win(h,live[0]);return}
 if(!roundDone(h)){h.turn=next(h,h.turn,o=>canAct(h,o));return}
 endStreet(h)}
// An uncalled bet goes back: the biggest bet this street beyond the second biggest.
function refund(h){
 let m=-1;for(const o of S4)if(m<0||h.bet[o]>h.bet[m])m=o;const second=Math.max(0,...S4.filter(o=>o!==m).map(o=>h.bet[o])),r=h.bet[m]-second;
 if(r>0){h.bet[m]-=r;h.tot[m]-=r;h.stack[m]+=r;h.allin[m]=0;h.refund[m]+=r}}
function endStreet(h){
 refund(h);for(const o of S4){h.bet[o]=0;h.acted[o]=0;h.fullAt[o]=-1;h.facedAt[o]=0;h.stepAt[o]=0}
 h.cur=0;h.minR=h.bb;h.full=0;h.raises=0;h.turn=-1;
 const live=liveOf(h),act=live.filter(o=>!h.allin[o]);
 if(h.street>=3){h.phase='show';return}
 if(act.length<=1){h.phase='run';h.show=live.slice();return}   // everyone (but one) is all in: hole cards up, the rest of the board comes out
 h.phase='deal'}
// Deal the next street from the deck (phase 'deal' → 'bet', or one step of an all-in run-out).
export function dealStreet(h,deck){
 if(h.phase!=='deal'&&h.phase!=='run')return false;
 h.street++;const k=h.street===1?3:1;for(let i=0;i<k;i++)h.board.push(deck.pop());
 for(const o of S4)h.last[o]=h.fold[o]?h.last[o]:null;
 if(h.phase==='run'){if(h.street>=3)h.phase='show';return true}
 h.phase='bet';h.turn=next(h,h.btn,o=>canAct(h,o));
 if(roundDone(h))endStreet(h);return true}
function win(h,w){const won=[0,0,0,0];won[w]=h.tot.reduce((a,b)=>a+b,0);
 h.phase='done';h.turn=-1;h.res={fold:1,w:[w],won,pots:[{amt:won[w],el:[w],w:[w]}],show:[],sc:[0,0,0,0],d:h.tot.map((t,s)=>won[s]-t)}}
// Main pot and side pots from what each seat put in. Caps are the totals of the seats that are all in.
export function pots(tot,fold,allin){
 const live=S4.filter(s=>!fold[s]&&tot[s]>0),caps=[...new Set(live.filter(s=>allin[s]).map(s=>tot[s]))].sort((a,b)=>a-b),out=[];let prev=0;
 for(const cap of caps){let amt=0;for(const s of S4)amt+=Math.max(0,Math.min(tot[s],cap)-prev);if(amt>0)out.push({amt,el:live.filter(s=>tot[s]>=cap)});prev=cap}
 let rest=0;for(const s of S4)rest+=Math.max(0,tot[s]-prev);
 if(rest>0){const el=live.filter(s=>tot[s]>prev);if(el.length)out.push({amt:rest,el});else if(out.length)out[out.length-1].amt+=rest;else out.push({amt:rest,el:live})}
 return out}
// Showdown: every pot to its best eligible hand; a split pot's odd chips go to the first winner left of the button.
export function showdown(h,holes){
 if(h.phase!=='show')return false;
 const live=liveOf(h),sc=[0,0,0,0],best=[null,null,null,null],won=[0,0,0,0];
 for(const s of live){const c=[...holes[s],...h.board];sc[s]=score(c);best[s]=best5(c)}
 const ps=pots(h.tot,h.fold,h.allin);
 for(const p of ps){const top=Math.max(...p.el.map(s=>sc[s])),w=p.el.filter(s=>sc[s]===top),each=Math.floor(p.amt/w.length),odd=p.amt-each*w.length;
  for(const s of w)won[s]+=each;if(odd){const first=next(h,h.btn,o=>w.includes(o));won[first]+=odd}p.w=w}
 h.phase='done';h.turn=-1;h.show=live.slice();
 h.res={fold:0,w:S4.filter(s=>won[s]>0&&live.includes(s)&&ps.some(p=>p.w.includes(s))),won,pots:ps,show:live.slice(),sc,best,d:h.tot.map((t,s)=>won[s]-t)};return true}
// Chips after the hand (behind + won).
export const chipsAfter=h=>h.stack.map((x,s)=>x+(h.res?h.res.won[s]:0));
// Run a hand's automatic steps (deal streets, all-in run-out, showdown) until someone must act or it is over. Simulations and tests.
export function settleAuto(h,deck,holes){for(let i=0;i<10;i++){if(h.phase==='deal'||h.phase==='run')dealStreet(h,deck);else if(h.phase==='show')showdown(h,holes);else break}}
// Who finished where when seats bust in the same hand: more chips at the start of that hand = the better place.
export function bustOrder(start,after,place){
 const out=S4.filter(s=>!place[s]&&start[s]>0&&after[s]===0).sort((a,b)=>start[a]-start[b]||a-b);   // worst first
 let left=S4.filter(s=>!place[s]&&start[s]>0).length;const pl=place.slice();
 for(const s of out)pl[s]=left--;
 const alive=S4.filter(s=>!pl[s]&&start[s]>0);if(alive.length===1)pl[alive[0]]=1;return pl}
// The button for the next hand. Three or more alive: it moves to the next alive seat. Two alive (heads-up: the button posts the small blind):
// the big blind goes to the first alive seat after last hand's big blind, so nobody pays the big blind twice in a row when the table
// goes heads-up (TDA rule 36), and the button is the other seat; after that the two simply alternate.
export function nextButton(chips,btn,lastBB){const alive=S4.filter(s=>chips[s]>0),nx=from=>{for(let i=1;i<=4;i++){const o=(from+i)%4;if(chips[o]>0)return o}return from};
 if(alive.length===2&&lastBB!=null&&lastBB>=0){const bb=nx(lastBB);return alive.find(s=>s!==bb)}
 return nx(btn)}
export const PRIZE=fee=>[0,2*fee,0,-fee,-fee];   // by place (index 1..4)

/* ---------- what one seat may see (whitelist; unknown fields never leave the host) ----------
   No deck, no board card still to come (only h.board, the dealt ones), no other hole cards unless they reached a showdown or an all-in run-out
   (h.show); folded hands are never shown. Host-only fields (bot clock, opponent notes) are not in the list. */
const KEEP=['st','game','v','ev','gid','seats','nm','cfg','score','bk','chs','lchs','rdy','pz','sub','co','hand','ph','stat','hdChips','hdBtn','hdPlace','hdDeadline','hdNextAt','hdTop','hdLv','hdFast','hdOver','hdRoster','hdD','hdEsc','hdPace'];
// the hand object field by field (nested objects too): a private field added to h, res, the log or a pot later stays on the host
const HKEEP=['btn','sbS','bbS','sb','bb','stack','bet','tot','fold','allin','inH','street','turn','cur','minR','full','acted','fullAt','facedAt','stepAt','n','board','show','phase','raises','aggr','start','refund'];
const pickOf=(o,keys)=>{if(!o||typeof o!=='object')return o??null;const r={};for(const k of keys)if(o[k]!==undefined)r[k]=JSON.parse(JSON.stringify(o[k]));return r};
const LOGK=['s','a','amt','paid','st','ai','ow','op'],LASTK=['a','amt','ai','op'],RESK=['fold','w','won','show','sc','best','d'],POTK=['amt','el','w'];
function handView(h){if(!h)return h;const o=pickOf(h,HKEEP);o.log=(h.log||[]).map(e=>pickOf(e,LOGK));o.last=(h.last||[]).map(e=>e?pickOf(e,LASTK):null);
 o.res=h.res?Object.assign(pickOf(h.res,RESK),{pots:(h.res.pots||[]).map(p=>pickOf(p,POTK))}):null;return o}
const EVK=['n','s','t','f'];
export function redact(g,seat){
 const out={};for(const k of KEEP)if(g[k]!==undefined)out[k]=JSON.parse(JSON.stringify(g[k]));
 if(g.ev)out.ev=pickOf(g.ev,EVK);if(g.hdH!==undefined)out.hdH=handView(g.hdH);
 const show=new Set((g.hdH&&g.hdH.show)||[]);
 out.hdHole=(g.hdHole||[null,null,null,null]).map((x,s)=>x&&(s===seat||(show.has(s)&&!(g.hdH&&g.hdH.fold[s])))?x.slice():null);
 return out}
